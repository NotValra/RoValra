import {
    RBXRenderer,
    RBXRendererScene,
    OutfitRenderer,
    Outfit,
    Authentication,
    API,
    RBX,
    CFrame,
    Vector3 as RVector3,
    ScaleAccessoryForRig,
    GetAttachedPart,
    FLAGS,
    getCameraCFrameForAvatarCustomized,
} from 'roavatar-renderer';
import * as THREE from 'three';
import { observeResize } from '../../../core/observer.js';
import {
    backgroundRendererRequests,
    getItemCardColorDynamic,
    getMainColor,
    setSceneColor,
} from '../../../core/utils/renderer.js';

export type ThumbnailCamera = {
    fieldOfViewDeg: number;
    yRotDeg: number;
    distanceScale: number;
};

export const DEFAULT_THUMBNAIL_CAMERA: ThumbnailCamera = {
    fieldOfViewDeg: 30,
    yRotDeg: -3,
    distanceScale: -1,
};

const OUTFIT_UPDATE_DELAY = 120;

const auth = new Authentication();

let scene: RBXRendererScene | undefined;
let outfitRenderer: OutfitRenderer | undefined;
let mountedContainer: HTMLElement | undefined;
let resizeHandle: { unobserve: () => void } | undefined;
let frameRequest: number | undefined;
let paused = false;
let idleEnabled = true;

let pendingOutfitJson: any;
let outfitUpdateTimer: ReturnType<typeof setTimeout> | undefined;

async function ensureRenderer(): Promise<boolean> {
    FLAGS.ONLINE_ASSETS = true;
    FLAGS.AUDIO_ENABLED = false;
    FLAGS.ENABLE_API_MESH_CACHE = true;
    FLAGS.ENABLE_API_RBX_CACHE = true;
    backgroundRendererRequests();

    if (!RBXRenderer.renderer) {
        const success = await RBXRenderer.fullSetup(false, false, false);
        if (!success) return false;
    }
    RBXRenderer.firstScene.noRect();

    if (!scene) {
        scene = RBXRenderer.addScene();
        RBXRenderer.setupScene('WellLit', undefined, scene);
        RBXRenderer.setupControls(scene);
    }

    return true;
}

function updateBackground(container: HTMLElement) {
    if (!scene) return;
    const color = getItemCardColorDynamic(container) ||
        getMainColor() || [43 / 255, 44 / 255, 51 / 255];
    setSceneColor(scene, color);
}

function renderLoop() {
    if (!scene) return;
    if (!paused) {
        if (mode === '3D') scene.controls?.update();
        else if (outfitRenderer?.currentRig) {
            RBXRenderer.addInstance(outfitRenderer.currentRig, auth, scene);
        }
        updateGuideTransform();
        RBXRenderer.renderScene(scene, true);
    }
    frameRequest = requestAnimationFrame(renderLoop);
}

function resize() {
    if (!mountedContainer) return;
    const width = mountedContainer.clientWidth;
    const height = mountedContainer.clientHeight;
    if (width > 0 && height > 0) {
        RBXRenderer.setRendererSize(width, height);
        applyCamera();
    }
}

export async function mountPreview(container: HTMLElement): Promise<boolean> {
    if (!(await ensureRenderer()) || !scene) return false;

    mountedContainer = container;
    const element = RBXRenderer.getRendererElement();
    element.classList.add('rovalra-advanced-canvas');
    element.classList.toggle('rovalra-advanced-canvas-hidden', paused);
    container.prepend(element);
    scene.shouldAnimate = true;
    scene.viewport = undefined;
    scene.scissor = undefined;

    updateBackground(container);
    resize();
    resizeHandle = observeResize(container, resize);

    if (frameRequest === undefined) renderLoop();
    return true;
}

export function unmountPreview() {
    if (frameRequest !== undefined) cancelAnimationFrame(frameRequest);
    frameRequest = undefined;

    resizeHandle?.unobserve();
    resizeHandle = undefined;

    if (outfitUpdateTimer) clearTimeout(outfitUpdateTimer);
    outfitUpdateTimer = undefined;
    pendingOutfitJson = undefined;

    hideAdjustGuide();
    if (outfitRenderer) {
        outfitRenderer.destroy();
        outfitRenderer = undefined;
    }

    if (scene) scene.shouldAnimate = false;
    const element = RBXRenderer.getRendererElement();
    if (element) {
        element.classList.remove(
            'rovalra-advanced-canvas',
            'rovalra-advanced-canvas-hidden',
        );
        element.remove();
    }
    mountedContainer = undefined;
    paused = false;
    resetThumbnailState();
}

export function setPreviewPaused(value: boolean) {
    paused = value;
    RBXRenderer.getRendererElement()?.classList.toggle(
        'rovalra-advanced-canvas-hidden',
        value,
    );
    if (!outfitRenderer) return;
    if (paused) outfitRenderer.stopAnimating();
    else applyPose();
}

function applyOutfit(avatarJson: any) {
    if (!scene) return;

    const outfit = new Outfit();
    outfit.fromJson(avatarJson);

    if (!outfitRenderer) {
        outfitRenderer = new OutfitRenderer(auth, outfit, scene);
        outfitRenderer.backgroundRenderer.affectSceneAppearance = false;
        outfitRenderer.doCameraUpdateOnLoad = mode === '3D';
        outfitRenderer.onSuccess.Connect(() => {
            hideAdjustGuide();
            setTimeout(applyPose, 0);
        });
        if (!paused && idleEnabled) outfitRenderer.startAnimating();
        outfitRenderer.setMainAnimation('idle');
    } else {
        outfitRenderer.setOutfit(outfit);
    }
}

export function setPreviewIdle(value: boolean) {
    if (idleEnabled === value) return;
    idleEnabled = value;
    if (outfitRenderer && !paused) applyPose();
}

function showRestPose(renderer: OutfitRenderer) {
    renderer.stopAnimating();
    renderer.animatorW?.restPose();
    renderer.currentRig?.preRender();
    if (scene && renderer.currentRig)
        RBXRenderer.addInstance(renderer.currentRig, auth, scene);
}

export function setPreviewAvatar(avatarJson: any, immediate = false) {
    pendingOutfitJson = avatarJson;
    if (immediate || !outfitRenderer) {
        if (outfitUpdateTimer) clearTimeout(outfitUpdateTimer);
        outfitUpdateTimer = undefined;
        applyOutfit(avatarJson);
        return;
    }
    if (outfitUpdateTimer) return;
    outfitUpdateTimer = setTimeout(() => {
        outfitUpdateTimer = undefined;
        if (pendingOutfitJson) applyOutfit(pendingOutfitJson);
    }, OUTFIT_UPDATE_DELAY);
}

export type PreviewMode = '3D' | 'Avatar';

const STANDARD_THUMBNAIL_CAMERA: ThumbnailCamera = {
    fieldOfViewDeg: 30,
    yRotDeg: 0,
    distanceScale: 1,
};

const FREEZE_FADE_TIME = 0.2;

type SavedCamera = {
    position: THREE.Vector3;
    target: THREE.Vector3;
    fov: number;
};
type ThumbnailFrame = { time?: number; keyframe?: number };

let mode: PreviewMode = '3D';
let fullBodyCamera: ThumbnailCamera = { ...DEFAULT_THUMBNAIL_CAMERA };
let saved3DCamera: SavedCamera | undefined;
let currentEmoteId: number | null = null;
let poseToken = 0;
const emoteFrameCache = new Map<number, Promise<ThumbnailFrame>>();

function resetThumbnailState() {
    mode = '3D';
    saved3DCamera = undefined;
    currentEmoteId = null;
    poseToken++;
}

function fovForSquare(fov: number): number {
    const [width, height] = RBXRenderer.resolution;
    const side = Math.min(width, height);
    if (!side || height <= side) return fov;
    const half = (fov * Math.PI) / 360;
    return (Math.atan(Math.tan(half) * (height / side)) * 360) / Math.PI;
}

function applyCamera() {
    if (!scene || mode === '3D') return;
    const rig = outfitRenderer?.currentRig;
    if (!rig) return;

    const camera =
        fullBodyCamera.distanceScale !== -1
            ? fullBodyCamera
            : STANDARD_THUMBNAIL_CAMERA;
    const cframe = getCameraCFrameForAvatarCustomized(
        rig,
        camera.fieldOfViewDeg,
        camera.yRotDeg,
    );
    if (!cframe) return;
    RBXRenderer.setCameraCFrame(cframe, scene);
    RBXRenderer.setCameraFov(fovForSquare(camera.fieldOfViewDeg), scene);
}

function readNumberValue(root: any, name: string): number | undefined {
    const child =
        root.FindFirstChild(name) ||
        root.GetDescendants().find((item: any) => item.Prop('Name') === name);
    if (!child) return undefined;
    const value = Number(child.PropOrDefault('Value', NaN));
    return Number.isFinite(value) ? value : undefined;
}

function getEmoteThumbnailFrame(emoteAssetId: number): Promise<ThumbnailFrame> {
    let promise = emoteFrameCache.get(emoteAssetId);
    if (promise) return promise;

    promise = (async () => {
        try {
            const result = await API.Asset.GetRBX(
                `rbxassetid://${emoteAssetId}`,
                undefined,
            );
            if (!(result instanceof RBX)) return { time: -1 };
            const dataModel = result.generateTree();
            const root = dataModel.GetChildren()[0];
            const time = root
                ? readNumberValue(root, 'ThumbnailTime')
                : undefined;
            const keyframe = root
                ? readNumberValue(root, 'ThumbnailKeyframe')
                : undefined;
            dataModel.Destroy();

            if (time !== undefined) return { time };
            if (keyframe !== undefined)
                return { keyframe: Math.max(0, Math.round(keyframe) - 1) };
        } catch (error) {
            console.warn(
                'RoValra: could not read emote thumbnail frame',
                error,
            );
        }
        return { time: -1 };
    })();

    emoteFrameCache.set(emoteAssetId, promise);
    return promise;
}

async function applyPose() {
    const renderer = outfitRenderer;
    if (!renderer?.currentRig) return;
    const token = ++poseToken;

    if (mode === '3D') {
        if (!idleEnabled) {
            showRestPose(renderer);
            return;
        }
        if (!paused) renderer.startAnimating();
        await renderer.setMainAnimation('idle');
        return;
    }

    renderer.stopAnimating();
    const emoteId = currentEmoteId;

    if (!emoteId) {
        showRestPose(renderer);
        applyCamera();
        return;
    }

    await renderer.setMainAnimation(`emote.${emoteId}`);
    const frame = await getEmoteThumbnailFrame(emoteId);
    if (token !== poseToken || renderer !== outfitRenderer) return;

    renderer.animateOnce(FREEZE_FADE_TIME, frame.time, frame.keyframe);
    applyCamera();
}

function save3DCamera() {
    if (!scene?.controls) return;
    saved3DCamera = {
        position: scene.camera.position.clone(),
        target: scene.controls.target.clone(),
        fov: scene.camera.fov,
    };
}

function restore3DCamera() {
    if (!scene?.controls || !saved3DCamera) return;
    scene.camera.position.copy(saved3DCamera.position);
    scene.controls.target.copy(saved3DCamera.target);
    scene.camera.fov = saved3DCamera.fov;
    scene.controls.update();
}

export function setPreviewMode(newMode: PreviewMode) {
    if (newMode === mode) return;

    if (mode === '3D') save3DCamera();
    mode = newMode;

    if (scene?.controls) scene.controls.enabled = mode === '3D';
    if (outfitRenderer) outfitRenderer.doCameraUpdateOnLoad = mode === '3D';

    if (mode === '3D') {
        if (saved3DCamera) restore3DCamera();
        else outfitRenderer?.centerCamera();
    } else {
        applyCamera();
    }
    applyPose();
}

export function setFullBodyThumbnail(
    camera: ThumbnailCamera,
    emoteAssetId: number | null,
) {
    fullBodyCamera = { ...camera };
    const emote = emoteAssetId || null;
    if (emote !== currentEmoteId) {
        currentEmoteId = emote;
        applyPose();
    } else {
        applyCamera();
    }
}

export type AdjustField = 'position' | 'rotation' | 'scale';
export type Coords = { X: number; Y: number; Z: number };
export type AdjustMeta = {
    position?: Coords;
    rotation?: Coords;
    scale?: Coords;
};

const AXIS_COLORS: Record<string, number> = {
    X: 0xe5484d,
    Y: 0x30a46c,
    Z: 0x3e7bfa,
};
const SCALE_GUIDE_COLOR = 0xffffff;
const ROTATION_SAMPLES = 32;
const BOX_CORNER_FRACTION = 0.06;
const BOX_CORNER_OPACITY = 0.5;

type AccessoryRefs = {
    rig: any;
    description: any;
    accessoryDescription: any;
    accessory: any;
    handle: any;
};

type Guide = {
    group: THREE.Group;
    part: any;
    marker?: THREE.Mesh;
    track?: (handleCFrame: CFrame) => CFrame;
    assetId: number;
};

let guide: Guide | undefined;

function findAccessory(assetId: number): AccessoryRefs | undefined {
    const rig = outfitRenderer?.currentRig;
    const description = rig
        ?.FindFirstChildOfClass('Humanoid')
        ?.FindFirstChildOfClass('HumanoidDescription');
    if (!rig || !description) return;

    const accessoryDescription = description
        .GetChildren()
        .find(
            (child: any) =>
                child.className === 'AccessoryDescription' &&
                Number(child.Prop('AssetId')) === assetId,
        );
    if (!accessoryDescription || accessoryDescription.Prop('IsLayered')) return;

    const accessory: any = accessoryDescription.PropOrDefault(
        'Instance',
        undefined,
    );
    const handle = accessory?.FindFirstChild('Handle');
    if (!accessory || !handle) return;

    return { rig, description, accessoryDescription, accessory, handle };
}

function toVector(coords: Coords | undefined, fallback: number) {
    return new RVector3(
        coords?.X ?? fallback,
        coords?.Y ?? fallback,
        coords?.Z ?? fallback,
    );
}

function applyAccessoryMeta(refs: AccessoryRefs, meta: AdjustMeta) {
    if (!outfitRenderer) return;
    refs.accessoryDescription.setProperty(
        'Position',
        toVector(meta.position, 0),
    );
    refs.accessoryDescription.setProperty(
        'Rotation',
        toVector(meta.rotation, 0),
    );
    refs.accessoryDescription.setProperty('Scale', toVector(meta.scale, 1));
    ScaleAccessoryForRig(
        refs.accessory,
        refs.rig,
        outfitRenderer.outfit,
        refs.description,
    );
    refs.rig.preRender();
}

export function previewAccessoryMeta(
    assetId: number,
    meta: AdjustMeta,
): boolean {
    const refs = findAccessory(assetId);
    if (!refs || !outfitRenderer || !scene) return false;

    try {
        applyAccessoryMeta(refs, meta);
    } catch (error) {
        console.warn('RoValra: live accessory preview failed', error);
        return false;
    }

    if (outfitRenderer.animationInterval === undefined) {
        RBXRenderer.addInstance(refs.rig, auth, scene);
    }

    if (guide?.assetId === assetId && guide.marker && guide.track) {
        const local = guide.part
            .Prop('CFrame')
            .inverse()
            .multiply(guide.track(refs.handle.Prop('CFrame')));
        const [x, y, z] = local.Position;
        guide.marker.position.set(x, y, z);
    }
    return true;
}

function localPoint(part: any, cframe: CFrame): THREE.Vector3 {
    const local = part.Prop('CFrame').inverse().multiply(cframe);
    return new THREE.Vector3(...local.Position);
}

function guideMaterial(color: number, opacity = 0.95) {
    return new THREE.LineBasicMaterial({
        color,
        depthTest: false,
        transparent: true,
        opacity,
    });
}

function makeLine(points: THREE.Vector3[], color: number, closed = false) {
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const line = closed
        ? new THREE.LineLoop(geometry, guideMaterial(color))
        : new THREE.Line(geometry, guideMaterial(color));
    line.renderOrder = 999;
    return line;
}

function makeDot(position: THREE.Vector3, color: number, radius: number) {
    const dot = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 12, 8),
        new THREE.MeshBasicMaterial({
            color,
            depthTest: false,
            transparent: true,
        }),
    );
    dot.position.copy(position);
    dot.renderOrder = 1000;
    return dot;
}

function makeBox(part: any, handleCFrame: CFrame, size: any, color: number) {
    const corners: THREE.Vector3[] = [];
    for (const x of [-1, 1])
        for (const y of [-1, 1])
            for (const z of [-1, 1])
                corners.push(
                    localPoint(
                        part,
                        handleCFrame.multiply(
                            new CFrame(
                                (x * size.X) / 2,
                                (y * size.Y) / 2,
                                (z * size.Z) / 2,
                            ),
                        ),
                    ),
                );
    const edges = [
        [0, 1],
        [2, 3],
        [4, 5],
        [6, 7],
        [0, 2],
        [1, 3],
        [4, 6],
        [5, 7],
        [0, 4],
        [1, 5],
        [2, 6],
        [3, 7],
    ];
    const points: THREE.Vector3[] = [];
    for (const [a, b] of edges) {
        const start = corners[a];
        const end = corners[b];
        points.push(start, start.clone().lerp(end, BOX_CORNER_FRACTION));
        points.push(end, end.clone().lerp(start, BOX_CORNER_FRACTION));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const lines = new THREE.LineSegments(
        geometry,
        guideMaterial(color, BOX_CORNER_OPACITY),
    );
    lines.renderOrder = 999;
    return lines;
}

export function hideAdjustGuide() {
    if (!guide) return;
    guide.group.removeFromParent();
    guide.group.traverse((object: any) => {
        object.geometry?.dispose?.();
        object.material?.dispose?.();
    });
    guide = undefined;
}

function updateGuideTransform() {
    if (!guide) return;
    const cframe = guide.part.PropOrDefault('CFrame', undefined);
    if (!cframe) return;
    guide.group.matrix.copy(cframe.getTHREEMatrix());
    guide.group.matrixWorldNeedsUpdate = true;
}

export function showAdjustGuide(
    assetId: number,
    meta: AdjustMeta,
    field: AdjustField,
    axis: 'X' | 'Y' | 'Z' | null,
    min: number,
    max: number,
) {
    hideAdjustGuide();
    if (!scene) return;
    const refs = findAccessory(assetId);
    if (!refs) return;
    const part = GetAttachedPart(refs.accessory, refs.rig);
    if (!part) return;

    const color = axis ? AXIS_COLORS[axis] : SCALE_GUIDE_COLOR;
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;

    const withValue = (value: number): AdjustMeta => {
        if (field === 'scale') {
            return { ...meta, scale: { X: value, Y: value, Z: value } };
        }
        const base = meta[field] || { X: 0, Y: 0, Z: 0 };
        return { ...meta, [field]: { ...base, [axis as string]: value } };
    };

    const size = refs.handle.Prop('Size');
    const radius = Math.max(size.X, size.Y, size.Z) / 2 + 0.15;
    let track: ((handleCFrame: CFrame) => CFrame) | undefined;

    try {
        if (field === 'position') {
            track = (cframe) => cframe;
            applyAccessoryMeta(refs, withValue(min));
            const start = localPoint(part, refs.handle.Prop('CFrame'));
            applyAccessoryMeta(refs, withValue(max));
            const end = localPoint(part, refs.handle.Prop('CFrame'));
            group.add(makeLine([start, end], color));
            group.add(makeDot(start, color, 0.035));
            group.add(makeDot(end, color, 0.035));
        } else if (field === 'rotation') {
            const offset =
                axis === 'Z'
                    ? new CFrame(0, radius, 0)
                    : new CFrame(0, 0, -radius);
            track = (cframe) => cframe.multiply(offset);
            const points: THREE.Vector3[] = [];
            for (let i = 0; i <= ROTATION_SAMPLES; i++) {
                const value = min + ((max - min) * i) / ROTATION_SAMPLES;
                applyAccessoryMeta(refs, withValue(value));
                points.push(
                    localPoint(part, track(refs.handle.Prop('CFrame'))),
                );
            }
            group.add(makeLine(points, color));
            group.add(makeDot(points[0], color, 0.03));
            group.add(makeDot(points[points.length - 1], color, 0.03));
        } else {
            applyAccessoryMeta(refs, withValue(min));
            group.add(
                makeBox(
                    part,
                    refs.handle.Prop('CFrame'),
                    refs.handle.Prop('Size'),
                    color,
                ),
            );
            applyAccessoryMeta(refs, withValue(max));
            group.add(
                makeBox(
                    part,
                    refs.handle.Prop('CFrame'),
                    refs.handle.Prop('Size'),
                    color,
                ),
            );
        }
    } finally {
        applyAccessoryMeta(refs, meta);
    }

    let marker: THREE.Mesh | undefined;
    if (track) {
        marker = makeDot(
            localPoint(part, track(refs.handle.Prop('CFrame'))),
            color,
            0.06,
        );
        group.add(marker);
    }

    guide = { group, part, marker, track, assetId };
    updateGuideTransform();
    scene.scene.add(group);
    if (outfitRenderer && outfitRenderer.animationInterval === undefined) {
        RBXRenderer.addInstance(refs.rig, auth, scene);
    }
}
