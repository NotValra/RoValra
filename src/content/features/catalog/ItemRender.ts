import { observeChildren, observeElement } from '../../core/observer.js';
import {
    RBXRenderer,
    Outfit,
    FLAGS,
    Authentication,
    OutfitRenderer,
    API,
    AssetTypes,
    CFrame,
    OutfitModel,
    AvatarType,
    Vec3,
    RBXRendererScene,
    Vector3,
    Vec2,
    AccessoryAssetTypes,
    LayeredAssetTypes,
    CACHE as RENDERER_CACHE,
    Property,
    DataType,
    Instance,
} from 'roavatar-renderer';
import { getPlaceIdFromUrl } from '../../core/idExtractor.js';
import { createDropdown } from '../../core/ui/dropdown.js';
import { Icon, ChangeIcon } from '../../core/ui/buildericon.js';
import { getAssets } from '../../core/assets.js';
import { isDarkMode } from '../../core/theme.js';
import { ts } from '../../core/locale/i18n.js';
import * as THREE from 'three';
import {
    backgroundRendererRequests,
    getItemCardColor,
    getMainColor,
    setSceneColor,
} from '../../core/utils/renderer.js';

const assets = getAssets();

//RENDERER FLAGS
FLAGS.ONLINE_ASSETS = true;
FLAGS.AUDIO_ENABLED = false;

let postProcessingEnabled = false;

backgroundRendererRequests();

const HOVER_FRAME_TIME = 5;
const HOVER_AUTO_SWITCH_ANIM_TIME = 3;
const HOVER_CAMERA_ROTATION_SPEED = 120;
const DEFAULT_ITEM_RENDER_LIGHTING_MULTIPLIER = 1.5;
const THUMBNAIL_CAMERA_PADDING = 1.1;
const R6_ANIMATION_NAMES = ['idle', 'walk', 'jump', 'fall', 'climb'];
const R15_ANIMATION_NAMES = [
    'idle',
    'walk',
    'run',
    'jump',
    'fall',
    'climb',
    'swim',
];

//outfit data
let ogAvatarDataLoaded = false;
let ogAvatarData = new OutfitModel();

let mainOutfit = new OutfitModel();
let itemHoverOutfit = new OutfitModel();

//rendering data
const mainScene = RBXRenderer.addScene();
const itemHoverScene = RBXRenderer.addScene();
RBXRenderer.firstScene.noRect();
mainScene.noRect();
itemHoverScene.noRect();

let needsMainOutfitRenderer = true;

let mainOutfitRenderer: OutfitRenderer | undefined = undefined;
let itemHoverOutfitRenderer: OutfitRenderer | undefined = undefined;

let startedRenderer = false;

let mainRendererEnabled = false;
let hoverPreviewEnabled = true;

let selectedAnimName = 'idle';
let accessoriesEnabled = true;
let itemOnlyEnabled = false;
let hideMainRigBody = false;
let mainRigAnimationsStopped = false;
let needsItemCameraFocus = false;
let mainItemId: number | undefined = undefined;
let mainCameraKey: string | undefined = undefined;
const itemOnlyCameras = new Map<
    string,
    { position: THREE.Vector3; target: THREE.Vector3 }
>();
const thumbnailCameraHandleOffsets = new Map<string, CFrame | null>();
const pendingThumbnailCameraHandleOffsets = new Set<string>();
let savedMainCamera:
    { position: THREE.Vector3; target: THREE.Vector3 } | undefined = undefined;
type ScenePlaneState = {
    plane: boolean;
    shadowPlane: boolean;
};

let mainSceneShadowsDisabled = false;
let defaultMainScenePlaneState: ScenePlaneState | undefined = undefined;

let currentlyLoadingAssets: boolean = false;
let pendingAnimationUpdate: boolean = false;

API.Events.OnLoadingAssets.Connect((newValue) => {
    currentlyLoadingAssets = newValue as boolean;
});

//dom info
let mainSceneContainer: HTMLElement | undefined = undefined;
let mainButtonContainer: HTMLElement | undefined = undefined;
let mousePos = [0, 0];
let buttonFor3d: HTMLElement | undefined = undefined;
let animationDropdown: HTMLElement | undefined = undefined;
let toggleAccessories: HTMLElement | undefined = undefined;
let buttonForRig: HTMLElement | undefined = undefined;
let buttonForItemOnly: HTMLElement | undefined = undefined;
let selectedRigType: AvatarType | undefined = undefined;

let lastUrl = window.location.href;
let lastCurrentHoveredItemElement: HTMLElement | undefined = undefined;
let currentHoveredItemFrames = 0;
let currentHoveredItemElement: HTMLElement | undefined = undefined;
let currentHoveredItemLink: string | undefined = undefined;
let currentHoveredItemThumbElement: HTMLElement | undefined = undefined;
let currentHoveredItemLoading = false;
let currentHoveredItemType: string | undefined = undefined;
let itemHoverCameraRotation = 0;
let itemHoverCameraRotating = false;
let itemHoverRotateButton: HTMLElement | undefined = undefined;
let itemHoverShouldAutoSwitchAnim = false;
let itemHoverAutoSwitchAnimTimePassed = 0;

const toggleDefaultButtons = (enabled: boolean) => {
    if (!mainButtonContainer) return;
    for (const child of mainButtonContainer.children) {
        if (child instanceof HTMLElement) {
            if (child.dataset.rovalraItemRendererControl) continue;
            child.style.display = enabled ? 'none' : '';
        }
    }

    //make size of left button container small so it doesnt affect button placement in the right container
    const leftAlignContainer = document.body.querySelector(
        '.thumbnail-ui-container > .bottom-align-container > .left-align-container',
    ) as HTMLElement;
    if (leftAlignContainer) {
        leftAlignContainer.style = enabled ? 'width: 0;' : '';
    }

    //stop animations from playing in robloxs animation preview since its super laggy
    if (enabled) {
        const bigstop = document.body.querySelector(
            '.enable-three-dee.btn-control > .icon-bigstop',
        ) as HTMLElement;
        if (bigstop) {
            bigstop.click();
        }
    }
};

const updateRigButtonText = () => {
    if (!buttonForRig) return;
    buttonForRig.textContent =
        selectedRigType || ogAvatarData.outfit.playerAvatarType || 'R15';
};

const updateAnimationDropdown = () => {
    if (!mainButtonContainer) return;
    if (animationDropdown) {
        animationDropdown.remove();
        animationDropdown = undefined;
    }

    if (
        !mainRendererEnabled ||
        hideMainRigBody ||
        mainOutfit.outfit.containsAssetType('EmoteAnimation')
    ) {
        return;
    }

    selectedAnimName = 'idle';
    const currentType =
        selectedRigType || ogAvatarData.outfit.playerAvatarType || 'R15';
    const isR6 = currentType === 'R6';
    const items = isR6 ? R6_ANIMATION_NAMES : R15_ANIMATION_NAMES;

    const trueItems = items.map((v) => {
        return { label: ts(`animations.${v}`), value: v };
    });

    const { element: dropdownElement } = createDropdown({
        // @ts-ignore
        items: trueItems,
        initialValue: 'idle',
        onValueChange: (value: string) => {
            selectedAnimName = value;
            if (mainOutfitRenderer)
                mainOutfitRenderer.setMainAnimation(selectedAnimName);
        },
    });
    animationDropdown = dropdownElement;
    animationDropdown.dataset.rovalraItemRendererControl = 'true';
    animationDropdown.style.zIndex = '2';
    animationDropdown.style.width = '110px';

    mainButtonContainer.prepend(animationDropdown);
    toggleDefaultButtons(mainRendererEnabled);
};

function getMainSceneDefaultLights() {
    return [
        mainScene.ambientLight,
        mainScene.directionalLight,
        mainScene.directionalLight2,
    ].filter((v) => {
        return !!v;
    });
}

function captureMainSceneDefaults() {
    if (!defaultMainScenePlaneState) {
        defaultMainScenePlaneState = {
            plane: mainScene.plane?.visible || false,
            shadowPlane: mainScene.shadowPlane?.visible || false,
        };
    }
}

function updateMainSceneShadows(force = false) {
    if (!force && mainSceneShadowsDisabled === itemOnlyEnabled) return;
    mainSceneShadowsDisabled = itemOnlyEnabled;

    if (mainScene.shadowPlane)
        mainScene.shadowPlane.visible =
            !mainSceneShadowsDisabled &&
            (defaultMainScenePlaneState?.shadowPlane ?? true);

    for (const light of getMainSceneDefaultLights()) {
        if (!(light instanceof THREE.DirectionalLight)) continue;
        if (light.userData.rovalraCastShadow === undefined)
            light.userData.rovalraCastShadow = light.castShadow;
        light.castShadow = mainSceneShadowsDisabled
            ? false
            : light.userData.rovalraCastShadow;
    }
}

function updateMousePos(e: MouseEvent) {
    mousePos = [e.clientX, e.clientY];
}

function stopItemHoverCameraRotation() {
    itemHoverCameraRotating = false;
}

function updateHoverRotateButton(bounds?: DOMRect) {
    if (!itemHoverRotateButton) return;

    if (!bounds) {
        itemHoverRotateButton.style.display = 'none';
        return;
    }

    itemHoverRotateButton.style.display = 'flex';
    itemHoverRotateButton.style.left = bounds.right - 40 + 'px';
    itemHoverRotateButton.style.top = bounds.bottom - 40 + 'px';
}

//roavatar loading icon positioning
function resetLoadingIconPos() {
    if (RBXRenderer.loadingIcon) {
        RBXRenderer.loadingIcon.style.position = 'fixed';
        RBXRenderer.loadingIcon.style.left = '';
        RBXRenderer.loadingIcon.style.top = '';
        RBXRenderer.loadingIcon.style.bottom = '';
        RBXRenderer.loadingIcon.style.right = '';
    }
}

function noLoadingIconPos() {
    if (RBXRenderer.loadingIcon) {
        RBXRenderer.loadingIcon.style.position = 'fixed';
        RBXRenderer.loadingIcon.style.left = '-100000px';
    }
}

function applyIconTheme(icon: string) {
    if (!isDarkMode()) {
        //eww! (i dont know how to do this in a better way)
        return icon.replace('fill%3D%22%23FFFFFF', 'fill%3D%22%23202227');
    }
    return icon;
}

//filled when only the item is shown, outlined when the avatar is shown
function updateItemOnlyIcon(iconElement: HTMLElement) {
    ChangeIcon(iconElement, { filled: itemOnlyEnabled });
}

function getApparelIcon() {
    let icon = accessoriesEnabled ? assets.apparelFillIcon : assets.apparelIcon;
    return applyIconTheme(icon);
}

function getAssetIdFromLink(itemLink: string | undefined) {
    if (
        !itemLink ||
        itemLink.includes('bundles/') ||
        itemLink.includes('looks/')
    )
        return undefined;
    const itemId = Number(getPlaceIdFromUrl(itemLink));
    return itemId || undefined;
}

function getThumbnailCameraHandleOffset(
    itemId: number,
    isR15: boolean,
): CFrame | 'pending' | undefined {
    const cacheKey = `${itemId}_${isR15}`;
    if (thumbnailCameraHandleOffsets.has(cacheKey))
        return thumbnailCameraHandleOffsets.get(cacheKey) ?? undefined;

    if (!pendingThumbnailCameraHandleOffsets.has(cacheKey)) {
        pendingThumbnailCameraHandleOffsets.add(cacheKey);
        API.Asset.GetRBX(
            `rbxassetid://${itemId}`,
            isR15
                ? { 'Roblox-AssetFormat': 'avatar_meshpart_accessory' }
                : undefined,
        )
            .then((rbx) => {
                let offset: CFrame | null = null;
                if (!(rbx instanceof Response)) {
                    const root = rbx.generateTree();
                    const accessory = root.FindFirstChildOfClass('Accessory');
                    const camera = accessory?.FindFirstChild('ThumbnailCamera');
                    const handle = accessory?.FindFirstChild('Handle');
                    if (camera?.IsA('Camera') && handle?.IsA('BasePart')) {
                        offset = (handle.Prop('CFrame') as CFrame)
                            .inverse()
                            .multiply(camera.Prop('CFrame') as CFrame);
                    }
                    root.Destroy();
                }
                thumbnailCameraHandleOffsets.set(cacheKey, offset);
            })
            .catch(() => thumbnailCameraHandleOffsets.set(cacheKey, null))
            .finally(() =>
                pendingThumbnailCameraHandleOffsets.delete(cacheKey),
            );
    }

    return 'pending';
}

function getItemThumbnailCamera(
    renderScene: RBXRendererScene,
    sceneContainer: HTMLElement | undefined,
    outfitRenderer: OutfitRenderer,
    itemId: number | undefined,
): { cframe: CFrame; target: Vec3 } | 'pending' | undefined {
    const rig = outfitRenderer.currentRig;
    if (!rig || !itemId) return;

    const humanoidDescription = rig
        .FindFirstChildOfClass('Humanoid')
        ?.FindFirstChildOfClass('HumanoidDescription');
    if (!humanoidDescription) return;

    let accessory: Instance | undefined = undefined;
    for (const desc of humanoidDescription.GetChildren()) {
        if (desc.className !== 'AccessoryDescription') continue;
        if (Number(desc.Prop('AssetId')) !== itemId) continue;
        accessory = desc.Prop('Instance') as Instance | undefined;
        break;
    }
    if (!accessory || accessory.destroyed || accessory.parent !== rig) return;

    let targetPart: Instance | undefined = undefined;
    let cameraCF: CFrame | undefined = undefined;

    const thumbnailCamera = accessory.FindFirstChild('ThumbnailCamera');
    const handle = accessory.FindFirstChild('Handle');
    if (thumbnailCamera?.IsA('Camera') && handle?.IsA('BasePart')) {
        const handleOffset = getThumbnailCameraHandleOffset(
            itemId,
            !!rig.FindFirstChild('UpperTorso'),
        );
        if (handleOffset === 'pending') return 'pending';
        if (handleOffset) {
            targetPart = handle;
            cameraCF = (handle.Prop('CFrame') as CFrame).multiply(handleOffset);
        }
    }

    if (!targetPart || !cameraCF) {
        const thumbnailConfiguration = accessory.FindFirstChild(
            'ThumbnailConfiguration',
        );
        if (!thumbnailConfiguration) return;

        const cameraTarget = thumbnailConfiguration.FindFirstChild(
            'ThumbnailCameraTarget',
        );
        const cameraValue = thumbnailConfiguration.FindFirstChild(
            'ThumbnailCameraValue',
        );
        if (
            !cameraTarget?.IsA('ObjectValue') ||
            !cameraValue?.IsA('CFrameValue')
        )
            return;

        targetPart = cameraTarget.Prop('Value') as Instance | undefined;
        if (!targetPart || !targetPart.IsA('BasePart')) return;

        cameraCF = (targetPart.Prop('CFrame') as CFrame).multiply(
            cameraValue.Prop('Value') as CFrame,
        );
    }

    const targetCF = targetPart.Prop('CFrame') as CFrame;
    const lookVector = cameraCF.lookVector();
    const upVector = cameraCF.upVector();
    const rightVector = cameraCF.rightVector();

    const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const target = targetCF.Position;
    const size = targetPart.Prop('Size') as Vector3;
    const camera = renderScene.camera;
    const tanY = Math.tan(((camera.fov / 2) * Math.PI) / 180);
    const bounds = sceneContainer?.getBoundingClientRect();
    const aspect =
        bounds && bounds.width > 0 && bounds.height > 0
            ? bounds.width / bounds.height
            : 1;
    const tanX = tanY * aspect;

    let distance = 0.1;
    for (const x of [-0.5, 0.5]) {
        for (const y of [-0.5, 0.5]) {
            for (const z of [-0.5, 0.5]) {
                const corner = targetCF.multiply(
                    new CFrame(size.X * x, size.Y * y, size.Z * z),
                ).Position;
                const offset: Vec3 = [
                    corner[0] - target[0],
                    corner[1] - target[1],
                    corner[2] - target[2],
                ];
                const depth = dot(offset, lookVector);
                distance = Math.max(
                    distance,
                    Math.abs(dot(offset, rightVector)) / tanX - depth,
                    Math.abs(dot(offset, upVector)) / tanY - depth,
                    camera.near * 2 - depth,
                );
            }
        }
    }
    distance *= THUMBNAIL_CAMERA_PADDING;
    if (!Number.isFinite(distance)) return;

    cameraCF.Position = [
        target[0] - lookVector[0] * distance,
        target[1] - lookVector[1] * distance,
        target[2] - lookVector[2] * distance,
    ];

    return { cframe: cameraCF, target };
}

//Updates camera for outfitRenderer based on added assetType
function assetTypeToCamera(
    renderScene: RBXRendererScene,
    outfitRenderer: OutfitRenderer,
    assetType: string,
    rotation = 0,
) {
    const rig = outfitRenderer.currentRig;
    if (!rig) return;

    let isR6 = false;
    if (rig.FindFirstChild('Torso')) {
        isR6 = true;
    }

    let partName = isR6 ? 'Torso' : 'UpperTorso';
    let cameraMultiplier = 1;
    let yOffsetMultiplier = 0;
    let xOffsetMultiplier = 0;
    let zOffset = 3;

    switch (assetType) {
        //head overview
        case 'Hat':
        case 'HairAccessory':
        case 'Head':
        case 'DynamicHead':
        case 'EarAccessory':
        case 'EyeAccessory': {
            cameraMultiplier = 1;
            partName = 'Head';
            if (isR6) cameraMultiplier *= 0.5;
            break;
        }
        //face close up
        case 'FaceAccessory':
        case 'Face':
        case 'FaceMakeup':
        case 'LipMakeup':
        case 'EyeMakeup':
        case 'EyebrowAccessory':
        case 'EyelashAccessory': {
            cameraMultiplier = 0.75;
            partName = 'Head';
            if (isR6) cameraMultiplier *= 0.5;
            break;
        }
        //neck close up
        case 'NeckAccessory': {
            cameraMultiplier = 0.75;
            partName = 'Head';
            yOffsetMultiplier = -0.5;
            if (isR6) cameraMultiplier *= 0.5;
            break;
        }
        //shoulder view
        case 'ShoulderAccessory': {
            cameraMultiplier = 1;
            partName = 'Head';
            yOffsetMultiplier = -0.5;
            if (isR6) cameraMultiplier *= 0.5;
            break;
        }
        //back view
        case 'BackAccessory': {
            cameraMultiplier = -cameraMultiplier;
            partName = isR6 ? 'Torso' : 'UpperTorso';
            break;
        }
        //waist view
        case 'WaistAccessory': {
            cameraMultiplier = 0.6;
            partName = isR6 ? 'Torso' : 'UpperTorso';
            yOffsetMultiplier = -0.75;
            break;
        }
        //torso view
        case 'TShirt':
        case 'Shirt':
        case 'TShirtAccessory':
        case 'ShirtAccessory':
        case 'JacketAccessory':
        case 'SweaterAccessory':
        case 'FrontAccessory':
        case 'Torso': {
            cameraMultiplier = 0.8;
            partName = isR6 ? 'Torso' : 'UpperTorso';
            break;
        }
        //legs view
        case 'Pants':
        case 'PantsAccessory':
        case 'ShortsAccessory':
        case 'DressSkirtAccessory':
        case 'LeftShoeAccessory':
        case 'RightShoeAccessory':
        case 'LeftLeg':
        case 'RightLeg': {
            cameraMultiplier = 0.5;
            partName = isR6 ? 'Torso' : 'UpperTorso';
            yOffsetMultiplier = -1.1;
            break;
        }
        case 'RightArm': {
            cameraMultiplier = 0.5;
            partName = isR6 ? 'Torso' : 'UpperTorso';
            xOffsetMultiplier = 0.5;
            break;
        }
        case 'LeftArm': {
            cameraMultiplier = 0.5;
            partName = isR6 ? 'Torso' : 'UpperTorso';
            xOffsetMultiplier = -0.5;
            break;
        }
        case 'Gear':
        case 'Animation':
        case 'MoodAnimation':
        case 'ClimbAnimation':
        case 'DeathAnimation':
        case 'FallAnimation':
        case 'IdleAnimation':
        case 'JumpAnimation':
        case 'RunAnimation':
        case 'SwimAnimation':
        case 'WalkAnimation':
        case 'PoseAnimation':
        case 'EmoteAnimation': {
            //default
            break;
        }
    }

    //calculate camera cframe
    const part = rig.FindFirstChild(partName);

    if (part) {
        const partCF = (part.Prop('CFrame') as CFrame).clone();
        partCF.Orientation = [0, 0, 0];
        const partSize = part.Prop('Size') as Vector3;
        const distance =
            Math.max(partSize.X, partSize.Y, partSize.Z) *
            zOffset *
            cameraMultiplier;
        const xOffset = partSize.X * xOffsetMultiplier;
        const rotationRadians = (rotation * Math.PI) / 180;
        const rotatedX =
            xOffset * Math.cos(rotationRadians) -
            -distance * Math.sin(rotationRadians);
        const rotatedZ =
            xOffset * Math.sin(rotationRadians) +
            -distance * Math.cos(rotationRadians);

        const targetPosition: Vec3 = [
            partCF.Position[0],
            partCF.Position[1] + partSize.Y * yOffsetMultiplier,
            partCF.Position[2],
        ];
        const cameraPosition: Vec3 = [
            targetPosition[0] + rotatedX,
            targetPosition[1],
            targetPosition[2] + rotatedZ,
        ];
        const cameraCF = CFrame.lookAt(cameraPosition, targetPosition);

        RBXRenderer.setCameraCFrame(cameraCF, renderScene);
    }
}

//loads users original avatar
async function loadOgAvatar() {
    //get avatar data for the user
    if (!ogAvatarDataLoaded) {
        const avatarData = await API.Avatar.GetAvatarModel();
        if (!(avatarData instanceof Response)) {
            ogAvatarData = avatarData;
            ogAvatarData.outfit.playerAvatarType =
                avatarData.outfit.playerAvatarType;
        }
    }
    ogAvatarDataLoaded = true;
}

//adds item to outfit
async function addItem(
    outfitModel: OutfitModel,
    itemId: any,
    itemType: string,
    typee: any,
) {
    const outfit = outfitModel.outfit;

    if (itemType === 'Bundle') {
        if (!(await outfit.addBundleId(itemId))) return;
    } else if (itemType === 'Asset') {
        if (!typee) {
            if (!(await outfit.addAssetId(itemId, new Authentication())))
                return;
        } else {
            outfit.removeAssetType(typee);
            outfit.addAsset(itemId, typee, '');
        }

        for (const asset of outfit.assets) {
            if (asset.assetType.name == 'AvatarBackground') {
                outfitModel.background = asset;
            }
        }
    } else if (itemType === 'Look') {
        const lookResult = await API.Looks.GetLook(itemId);
        console.log(lookResult);
        if (lookResult instanceof Response) return;
        const newOutfit = new Outfit();
        const success = newOutfit.fromLook(
            lookResult.look,
            new Authentication(),
        );
        if (!success) return;
        outfit.assets = newOutfit.assets;
        outfit.scale = newOutfit.scale;
        if (!selectedRigType) {
            selectedRigType = newOutfit.playerAvatarType;
            updateRigButtonText();
        }
        outfit.playerAvatarType = selectedRigType;
        outfit.bodyColors = newOutfit.bodyColors;
    }
}

//adds item to outfit based on item link
async function addItemFromLink(
    outfit: OutfitModel,
    itemLink: string,
    typee?: any,
) {
    const itemId = getPlaceIdFromUrl(itemLink);
    let itemType = itemLink.includes('bundles/') ? 'Bundle' : 'Asset';
    if (itemLink.includes('looks/')) {
        itemType = 'Look';
    }
    await addItem(outfit, itemId, itemType, typee);
}

//adds item you are hovering over to outfitRenderer outfit
function loadCurrentHoveredItem() {
    const originalCurrentHoveredItemElement = currentHoveredItemElement;
    const targetLink = currentHoveredItemLink;
    if (!targetLink) return;
    const targetType = currentHoveredItemType;

    const buildHoverOutfit = ogAvatarData.clone();
    if (!itemHoverOutfitRenderer) return;
    itemHoverOutfitRenderer.setOutfitModel(buildHoverOutfit);
    itemHoverOutfitRenderer.setMainAnimation('idle');

    currentHoveredItemLoading = true;

    const originalIdleAnimation = buildHoverOutfit.outfit.assets.filter((v) => {
        return v.assetType.name === 'IdleAnimation';
    })[0]?.id;
    itemHoverShouldAutoSwitchAnim = false;
    itemHoverAutoSwitchAnimTimePassed = 0;

    addItemFromLink(buildHoverOutfit, targetLink, targetType).then(() => {
        if (
            currentHoveredItemElement !== originalCurrentHoveredItemElement ||
            currentHoveredItemLink !== targetLink
        )
            return;
        const newIdleAnimation = buildHoverOutfit.outfit.assets.filter((v) => {
            return v.assetType.name === 'IdleAnimation';
        })[0]?.id;
        if (originalIdleAnimation !== newIdleAnimation)
            itemHoverShouldAutoSwitchAnim = true;

        currentHoveredItemLoading = false;
        itemHoverOutfit = buildHoverOutfit;
        if (itemHoverOutfitRenderer) {
            itemHoverOutfitRenderer.setOutfitModel(itemHoverOutfit);
            playAppropriateAnim(itemHoverOutfit, itemHoverOutfitRenderer);
        }
    });
}

function canHideBodyForOutfit(outfitModel: OutfitModel) {
    const assets = outfitModel.outfit.assets;
    return (
        assets.length > 0 &&
        assets.every(
            (asset) =>
                AccessoryAssetTypes.includes(asset.assetType.name) ||
                LayeredAssetTypes.includes(asset.assetType.name),
        )
    );
}

function updateMainRigBodyVisibility() {
    const rig = mainOutfitRenderer?.currentRig;
    if (!rig) return;

    for (const child of rig.GetChildren()) {
        if (!child.IsA('BasePart') || child.Prop('Name') === 'HumanoidRootPart')
            continue;

        //add _OriginalTransparency to parts, in case they should be transparent when "visible"
        if (
            !child.HasProperty('_OriginalTransparency') &&
            child.HasProperty('Transparency')
        ) {
            child.addProperty(
                new Property('_OriginalTransparency', DataType.NonSerializable),
                child.Prop('Transparency'),
            );
        }

        const transparency = hideMainRigBody
            ? 1
            : child.PropOrDefault('_OriginalTransparency', 0);
        if (child.Prop('Transparency') !== transparency) {
            child.setProperty('Transparency', transparency);
        }
    }
}

function updateMainRigAnimationState() {
    if (!mainOutfitRenderer) return;
    const controls = mainScene.controls;

    if (hideMainRigBody && !mainRigAnimationsStopped) {
        mainOutfitRenderer.stopAnimating();
        mainRigAnimationsStopped = true;

        if (controls) {
            savedMainCamera = {
                position: mainScene.camera.position.clone(),
                target: controls.target.clone(),
            };
        }
    } else if (!hideMainRigBody && mainRigAnimationsStopped) {
        mainOutfitRenderer.startAnimating();
        mainRigAnimationsStopped = false;

        if (controls && savedMainCamera) {
            mainScene.camera.position.copy(savedMainCamera.position);
            controls.target.copy(savedMainCamera.target);
            controls.update();
        }
        savedMainCamera = undefined;
    }

    if (!mainRigAnimationsStopped) return;

    const rig = mainOutfitRenderer.currentRig;
    if (!rig) return;
    mainOutfitRenderer.animatorW?.restPose();
    rig.preRender();
    RBXRenderer.addInstance(rig, mainOutfitRenderer.auth, mainScene);
}

function focusCameraOnWornItem() {
    const rig = mainOutfitRenderer?.currentRig;
    const controls = mainScene.controls;
    if (!rig || !controls) return false;

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    let foundItem = false;

    for (const accessory of rig.GetChildren()) {
        if (accessory.className !== 'Accessory') continue;
        const handle = accessory.FindFirstChild('Handle');
        if (!handle || !handle.IsA('BasePart')) continue;

        const position = (handle.Prop('CFrame') as CFrame).Position;
        const size = handle.Prop('Size') as Vector3;
        const halfSize = Math.max(size.X, size.Y, size.Z) / 2;

        for (let i = 0; i < 3; i++) {
            min[i] = Math.min(min[i], position[i] - halfSize);
            max[i] = Math.max(max[i], position[i] + halfSize);
        }
        foundItem = true;
    }

    if (!foundItem) return false;

    const center: Vec3 = [
        (min[0] + max[0]) / 2,
        (min[1] + max[1]) / 2,
        (min[2] + max[2]) / 2,
    ];
    const extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    const distance = Math.max(extent * 1.75, 1.5);

    controls.target.set(...center);
    mainScene.camera.position.set(
        center[0],
        center[1] + distance * 0.15,
        center[2] - distance,
    );
    controls.update();

    return true;
}

function focusItemOnlyCamera() {
    const controls = mainScene.controls;

    const savedCamera = mainCameraKey && itemOnlyCameras.get(mainCameraKey);
    if (savedCamera && controls) {
        mainScene.camera.position.copy(savedCamera.position);
        controls.target.copy(savedCamera.target);
        controls.update();
        return true;
    }

    const thumbnailCamera =
        mainOutfitRenderer &&
        getItemThumbnailCamera(
            mainScene,
            mainSceneContainer,
            mainOutfitRenderer,
            mainItemId,
        );

    if (thumbnailCamera === 'pending') return false;

    if (thumbnailCamera && controls) {
        RBXRenderer.setCameraCFrame(thumbnailCamera.cframe, mainScene);
        controls.target.set(...thumbnailCamera.target);
        controls.update();
        return true;
    }

    return focusCameraOnWornItem();
}

function playAppropriateAnim(
    outfitModel: OutfitModel,
    outfitRenderer: OutfitRenderer,
) {
    const outfit = outfitModel.outfit;

    if (outfit.containsAssetType('EmoteAnimation')) {
        for (const asset of outfit.assets) {
            if (asset.assetType.name === 'EmoteAnimation') {
                outfitRenderer.setMainAnimation(`emote.${asset.id}`);
            }
        }
    } else {
        if (outfitRenderer === mainOutfitRenderer) {
            outfitRenderer.setMainAnimation(selectedAnimName);
        } else {
            outfitRenderer.setMainAnimation('idle');
        }
    }
}

async function startRenderer() {
    if (startedRenderer) return true;

    //flags (these are set to true since the avatar is frequently changed)
    FLAGS.ENABLE_API_MESH_CACHE = true;
    FLAGS.ENABLE_API_RBX_CACHE = true;

    //cache limits (i doubt this actually does much at all, maybe we save like 10mb...)
    RENDERER_CACHE.Mesh.maxEntries = 150;
    RENDERER_CACHE.AssetBuffer.maxEntries = 150;
    RENDERER_CACHE.IsLayered.maxEntries = 100;
    RENDERER_CACHE.ItemDetails.maxEntries = 50;
    RENDERER_CACHE.ItemOwned.maxEntries = 50;

    FLAGS.USE_POST_PROCESSING = postProcessingEnabled;

    let success = true;
    if (RBXRenderer.renderer) {
        RBXRenderer.setupScene();
        RBXRenderer.setupControls();
    } else {
        success = await RBXRenderer.fullSetup(true, true, false);
    }
    if (!success) return false;
    startedRenderer = true;

    if (postProcessingEnabled) RBXRenderer.createEffectComposer(mainScene);

    if (RBXRenderer.loadingIcon) RBXRenderer.loadingIcon.style.zIndex = '2';
    noLoadingIconPos();

    //main
    RBXRenderer.setupControls(mainScene);
    mainScene.controls?.addEventListener('end', () => {
        if (!hideMainRigBody || needsItemCameraFocus || !mainCameraKey) return;
        itemOnlyCameras.set(mainCameraKey, {
            position: mainScene.camera.position.clone(),
            target: mainScene.controls!.target.clone(),
        });
    });
    RBXRenderer.setupScene(undefined, undefined, mainScene);
    mainOutfitRenderer = new OutfitRenderer(
        new Authentication(),
        mainOutfit,
        mainScene,
    );
    mainOutfitRenderer.backgroundRenderer.affectSceneAppearance = false;
    mainOutfitRenderer.startAnimating();
    mainOutfitRenderer.setMainAnimation(selectedAnimName);

    //itemHover
    RBXRenderer.setupScene(undefined, undefined, itemHoverScene);
    itemHoverOutfitRenderer = new OutfitRenderer(
        new Authentication(),
        itemHoverOutfit,
        itemHoverScene,
    );
    itemHoverOutfitRenderer.backgroundRenderer.affectSceneAppearance = false;
    itemHoverOutfitRenderer.startAnimating();
    itemHoverOutfitRenderer.setMainAnimation('idle');

    //add renderer element in such a way that allows us to render anywhere on screen
    const rendererElement = RBXRenderer.getRendererElement();
    rendererElement.style.position = 'fixed';
    rendererElement.style.left = '0px';
    rendererElement.style.top = '0px';
    rendererElement.style.zIndex = '1';
    document.body.appendChild(rendererElement);
    createHoverRotateButton();
    document.body.addEventListener('mousemove', updateMousePos);
    document.body.addEventListener('pointerup', stopItemHoverCameraRotation);

    mainScene.wellLitDirectionalLightIntensity *=
        DEFAULT_ITEM_RENDER_LIGHTING_MULTIPLIER;
    itemHoverScene.wellLitDirectionalLightIntensity *=
        DEFAULT_ITEM_RENDER_LIGHTING_MULTIPLIER;
    //update theme
    if (!isDarkMode()) {
        RBXRenderer.setBackgroundColor(0xdbdbdc);
    }

    captureMainSceneDefaults();

    return true;
}

//update main renderer outfit for item
async function updateMainRenderer() {
    if (!startedRenderer || !mainRendererEnabled) return;
    const targetUrl = window.location.href;

    needsMainOutfitRenderer =
        targetUrl.includes('/catalog') ||
        targetUrl.includes('/bundles') ||
        targetUrl.includes('/looks');

    //set main renderer's outfit back to original
    await loadOgAvatar();

    if (window.location.href !== targetUrl) return;

    if (needsMainOutfitRenderer) {
        //item only uses a blank character (no user items or background) with the same rig type
        const buildOutfit = itemOnlyEnabled
            ? new OutfitModel()
            : ogAvatarData.clone();
        buildOutfit.outfit.playerAvatarType =
            selectedRigType || ogAvatarData.outfit.playerAvatarType;

        //remove accessories if theyre disabled
        if (accessoriesEnabled === false) {
            const assetsToRemove = [];

            for (const asset of buildOutfit.outfit.assets) {
                if (
                    asset.assetType.name.includes('Accessory') ||
                    asset.assetType.name === 'Hat'
                ) {
                    assetsToRemove.push(asset.id);
                }
            }

            for (const assetToRemove of assetsToRemove) {
                buildOutfit.outfit.removeAsset(assetToRemove);
            }
        }

        //add item to main renderer's outfit
        await addItemFromLink(buildOutfit, targetUrl);

        if (window.location.href !== targetUrl) return;

        mainOutfit = buildOutfit;

        //only hide the body for items that dont need one (clothing, body parts etc still show the body)
        hideMainRigBody = itemOnlyEnabled && canHideBodyForOutfit(mainOutfit);
        mainItemId = getAssetIdFromLink(targetUrl);
        mainCameraKey = new URL(targetUrl).pathname;
        needsItemCameraFocus = hideMainRigBody;

        if (mainOutfitRenderer) {
            //camera is centered on the item instead of the rig while previewing only the item
            mainOutfitRenderer.doCameraUpdateOnLoad = !hideMainRigBody;
            mainOutfitRenderer.setOutfitModel(mainOutfit);
            playAppropriateAnim(mainOutfit, mainOutfitRenderer);
            pendingAnimationUpdate = true;

            updateRigButtonText();
            updateAnimationDropdown();
        }
    }
}

let lastFrameTime = Date.now() / 1000;
//runs every frame
function customAnimate() {
    const deltaTime = Date.now() / 1000 - lastFrameTime;

    //SPA support
    if (window.location.href !== lastUrl) {
        lastUrl = window.location.href;
        if (mainRendererEnabled) {
            updateMainRenderer();
        }
    }

    if (pendingAnimationUpdate && mainOutfitRenderer) {
        if (
            !mainOutfitRenderer.currentlyChangingRig &&
            !mainOutfitRenderer.currentlyUpdating &&
            !currentlyLoadingAssets
        ) {
            playAppropriateAnim(mainOutfit, mainOutfitRenderer);
            pendingAnimationUpdate = false;
        }
    }

    //renderer size
    const newSize: Vec2 = [window.innerWidth, window.innerHeight];
    if (
        RBXRenderer.resolution[0] !== newSize[0] ||
        RBXRenderer.resolution[1] !== newSize[1]
    ) {
        RBXRenderer.setRendererSize(...newSize);
    }

    noLoadingIconPos();

    //main scene and renderer element
    let mouseWithin = false;

    const rendererElement = RBXRenderer.getRendererElement();
    if (mainSceneContainer) {
        const mainSceneBounds = mainSceneContainer.getBoundingClientRect();
        if (!currentHoveredItemElement && mainRendererEnabled) {
            resetLoadingIconPos();
            if (RBXRenderer.loadingIcon) {
                RBXRenderer.loadingIcon.style.left =
                    mainSceneBounds.left + 12 + 'px';
                RBXRenderer.loadingIcon.style.top =
                    mainSceneBounds.top + 12 + 'px';
            }
        }

        mainScene.setRect(mainSceneBounds);

        //only make it interactive if mouse is within frame
        mouseWithin =
            mousePos[0] > mainSceneBounds.left &&
            mousePos[0] < mainSceneBounds.right &&
            mousePos[1] > mainSceneBounds.top &&
            mousePos[1] < mainSceneBounds.bottom;
    }

    rendererElement.style.pointerEvents = mouseWithin ? 'auto' : 'none';

    //plane position to avoid z fighting with background
    mainScene.plane?.position.set(0, -0.1, 0);
    mainScene.shadowPlane?.position.set(0, -0.1, 0);
    itemHoverScene.plane?.position.set(0, -0.1, 0);
    itemHoverScene.shadowPlane?.position.set(0, -0.1, 0);

    //disable main renderer
    if (!mainRendererEnabled) {
        mainScene.noRect();
        rendererElement.style.pointerEvents = 'none';
    }

    //current hovered item logic
    if (
        hoverPreviewEnabled &&
        currentHoveredItemElement &&
        currentHoveredItemThumbElement &&
        !currentlyLoadingAssets &&
        !currentHoveredItemLoading &&
        currentHoveredItemFrames > HOVER_FRAME_TIME + 1
    ) {
        const itemHoverBounds =
            currentHoveredItemThumbElement.getBoundingClientRect();
        itemHoverScene.setRect(itemHoverBounds);
        updateHoverRotateButton(itemHoverBounds);
    } else {
        itemHoverScene.noRect();
        updateHoverRotateButton();
    }

    if (currentHoveredItemElement !== lastCurrentHoveredItemElement) {
        currentHoveredItemFrames = 0;
        lastCurrentHoveredItemElement = currentHoveredItemElement;
    }

    if (
        hoverPreviewEnabled &&
        currentHoveredItemElement &&
        currentHoveredItemFrames === HOVER_FRAME_TIME
    ) {
        loadCurrentHoveredItem();
    }

    if (hoverPreviewEnabled && currentHoveredItemElement) {
        currentHoveredItemFrames += 1;
    }

    if (itemHoverCameraRotating) {
        itemHoverCameraRotation =
            (itemHoverCameraRotation +
                HOVER_CAMERA_ROTATION_SPEED * deltaTime) %
            360;
    }

    //update item hover camera
    if (itemHoverOutfitRenderer)
        assetTypeToCamera(
            itemHoverScene,
            itemHoverOutfitRenderer,
            currentHoveredItemType!,
            itemHoverCameraRotation,
        );

    //update item hover animation (for animation packs)
    itemHoverAutoSwitchAnimTimePassed += deltaTime;
    if (
        itemHoverAutoSwitchAnimTimePassed >= HOVER_AUTO_SWITCH_ANIM_TIME &&
        itemHoverShouldAutoSwitchAnim
    ) {
        itemHoverAutoSwitchAnimTimePassed = 0;

        const animationNames =
            itemHoverOutfit.outfit.playerAvatarType === 'R15'
                ? R15_ANIMATION_NAMES
                : R6_ANIMATION_NAMES;
        const currentIndex = animationNames.indexOf(
            itemHoverOutfitRenderer?.animatorW?.data?.currentAnimation || '',
        );
        if (currentIndex > -1) {
            const nextIndex = (currentIndex + 1) % animationNames.length;
            itemHoverOutfitRenderer?.setMainAnimation(
                animationNames[nextIndex],
            );
        }
    }

    //loading icon
    if (
        hoverPreviewEnabled &&
        currentHoveredItemElement &&
        currentHoveredItemFrames >= HOVER_FRAME_TIME &&
        (currentlyLoadingAssets || currentHoveredItemLoading)
    ) {
        if (currentHoveredItemThumbElement && RBXRenderer.loadingIcon) {
            const itemHoverBounds =
                currentHoveredItemThumbElement.getBoundingClientRect();
            resetLoadingIconPos();
            RBXRenderer.loadingIcon.style.left =
                itemHoverBounds.left + 12 + 'px';
            RBXRenderer.loadingIcon.style.top = itemHoverBounds.top + 12 + 'px';
        }
    }

    //rig body parts get replaced when the outfit changes, so keep their visibility up to date
    updateMainRigBodyVisibility();
    updateMainRigAnimationState();
    updateMainSceneShadows();

    //focus camera on the item once it has loaded
    if (
        needsItemCameraFocus &&
        mainOutfitRenderer &&
        !mainOutfitRenderer.currentlyUpdating &&
        !mainOutfitRenderer.currentlyChangingRig &&
        !currentlyLoadingAssets
    ) {
        if (focusItemOnlyCamera()) needsItemCameraFocus = false;
    }

    //render
    RBXRenderer.animateAll(false);

    lastFrameTime = Date.now() / 1000;
    window.requestAnimationFrame(customAnimate);
}

function removeCurrentHoveredItemData() {
    currentHoveredItemElement = undefined;
    currentHoveredItemThumbElement = undefined;
    currentHoveredItemLink = undefined;
    currentHoveredItemType = undefined;
    currentHoveredItemFrames = 0;
    itemHoverCameraRotating = false;
    itemHoverCameraRotation = 0;
    updateHoverRotateButton();
}

function createHoverRotateButton() {
    if (itemHoverRotateButton) {
        return;
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rovalra-hover-rotate-button';
    button.setAttribute('aria-label', ts('itemRender.rotatePreview'));
    button.innerHTML = `
        <svg focusable="false" aria-hidden="true" viewBox="0 0 24 24">
            <path d="M12 6v3l4-4-4-4v3c-4.42 0-8 3.58-8 8 0 1.57.46 3.03 1.24 4.26L6.7 14.8c-.45-.83-.7-1.79-.7-2.8 0-3.31 2.69-6 6-6m6.76 1.74L17.3 9.2c.44.84.7 1.79.7 2.8 0 3.31-2.69 6-6 6v-3l-4 4 4 4v-3c4.42 0 8-3.58 8-8 0-1.57-.46-3.03-1.24-4.26"></path>
        </svg>
    `;

    button.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
    });
    button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        itemHoverCameraRotating = true;
        button.setPointerCapture?.(e.pointerId);
    });
    button.addEventListener('pointerup', stopItemHoverCameraRotation);
    button.addEventListener('pointercancel', stopItemHoverCameraRotation);
    button.addEventListener('lostpointercapture', stopItemHoverCameraRotation);
    button.addEventListener('mouseleave', () => {
        stopItemHoverCameraRotation();
        if (
            currentHoveredItemThumbElement &&
            !currentHoveredItemThumbElement.matches(':hover')
        ) {
            removeCurrentHoveredItemData();
        }
    });

    itemHoverRotateButton = button;
    document.body.appendChild(button);
}

function updateHoveredItemTypeFromThumbnail(
    itemThumbnailImageContainer: HTMLElement,
) {
    if (itemThumbnailImageContainer) {
        const itemThumbnailImage = itemThumbnailImageContainer.children[0];
        if (
            itemThumbnailImage &&
            itemThumbnailImage instanceof HTMLImageElement &&
            itemThumbnailImage.src
        ) {
            const potentialAssetType = itemThumbnailImage.src.split('/')[6];
            if (AssetTypes.includes(potentialAssetType)) {
                currentHoveredItemType = potentialAssetType;
            }
        }
    }
}

async function asyncInit() {
    await new Promise((resolve) => {
        chrome.storage.local.get(
            {
                marketplace3DRenderHoverPreviewDisabled: false,
                marketplace3DRenderItemOnly: false,
            },
            (data) => {
                itemOnlyEnabled = data.marketplace3DRenderItemOnly === true;
                hoverPreviewEnabled =
                    !data.marketplace3DRenderHoverPreviewDisabled;
                resolve(null);
            },
        );
    });

    //update main renderer
    observeElement('.thumbnail-holder', (element: HTMLElement) => {
        const url = window.location.href;
        if (
            !url.includes('/catalog') &&
            !url.includes('/bundles') &&
            !url.includes('/looks')
        )
            return;

        mainSceneContainer = element;

        updateMainRenderer();
    });

    //buttons for main thumbnail
    observeElement('.thumbnail-button-container', (element: HTMLElement) => {
        const url = window.location.href;
        if (
            !url.includes('/catalog') &&
            !url.includes('/bundles') &&
            !url.includes('/looks')
        )
            return;

        mainButtonContainer = element;

        toggleDefaultButtons(mainRendererEnabled);

        //create 3d toggle button
        if (!buttonFor3d) {
            buttonFor3d = document.createElement('button');
            buttonFor3d.className =
                'enable-three-dee btn-control button-placement btn-control-md btn--width';
            buttonFor3d.dataset.rovalraItemRendererControl = 'true';
            buttonFor3d.style.zIndex = '2';

            const buttonFor3dIcon = document.createElement('img');
            buttonFor3dIcon.src = applyIconTheme(
                mainRendererEnabled ? assets.closeIcon : assets.viewInArIcon,
            );

            buttonFor3d.appendChild(buttonFor3dIcon);

            buttonFor3d.addEventListener('click', (e) => {
                e.preventDefault();
                mainRendererEnabled = !mainRendererEnabled;
                chrome.storage.local.set({
                    marketplace3DRenderActive: mainRendererEnabled,
                });

                if (mainRendererEnabled) {
                    void startRenderer().then(async (success) => {
                        if (!success) return;
                        if (!animationLoopStarted) {
                            animationLoopStarted = true;
                            customAnimate();
                        }
                        await updateMainRenderer();
                    });
                }

                //switch out default buttons with custom
                buttonFor3dIcon.src = applyIconTheme(
                    mainRendererEnabled
                        ? assets.closeIcon
                        : assets.viewInArIcon,
                );
                updateAnimationDropdown();
                if (toggleAccessories)
                    toggleAccessories.style.display = mainRendererEnabled
                        ? ''
                        : 'none';
                if (buttonForRig)
                    buttonForRig.style.display = mainRendererEnabled
                        ? ''
                        : 'none';
                if (buttonForItemOnly)
                    buttonForItemOnly.style.display = mainRendererEnabled
                        ? ''
                        : 'none';
                toggleDefaultButtons(mainRendererEnabled);
            });
        }
        const b3dIcon = buttonFor3d.querySelector('img');
        if (b3dIcon) {
            b3dIcon.src = applyIconTheme(
                mainRendererEnabled ? assets.closeIcon : assets.viewInArIcon,
            );
        }

        //create accessories toggle button
        if (!toggleAccessories) {
            toggleAccessories = document.createElement('button');
            toggleAccessories.className =
                'enable-three-dee btn-control button-placement btn-control-md btn--width';
            toggleAccessories.dataset.rovalraItemRendererControl = 'true';
            toggleAccessories.style.zIndex = '2';
            toggleAccessories.style.display = mainRendererEnabled ? '' : 'none';

            const toggleAccessoriesIcon = document.createElement('img');
            toggleAccessoriesIcon.src = getApparelIcon();

            toggleAccessories.appendChild(toggleAccessoriesIcon);

            toggleAccessories.addEventListener('click', () => {
                accessoriesEnabled = !accessoriesEnabled;
                updateMainRenderer();
                toggleAccessoriesIcon.src = getApparelIcon();
            });
        }
        toggleAccessories.style.display = mainRendererEnabled ? '' : 'none';
        const toggleAccessoriesIcon = toggleAccessories.querySelector('img');
        if (toggleAccessoriesIcon) toggleAccessoriesIcon.src = getApparelIcon();

        if (!buttonForRig) {
            buttonForRig = document.createElement('button');
            buttonForRig.className =
                'enable-three-dee btn-control button-placement btn-control-md btn--width';
            buttonForRig.dataset.rovalraItemRendererControl = 'true';
            buttonForRig.style.zIndex = '2';
            buttonForRig.style.display = mainRendererEnabled ? '' : 'none';
            buttonForRig.style.color = 'var(--rovalra-main-text-color)';
            buttonForRig.style.fontSize = '12px';
            buttonForRig.style.fontWeight = 'bold';

            buttonForRig.addEventListener('click', async () => {
                const currentType =
                    selectedRigType || ogAvatarData.outfit.playerAvatarType;
                selectedRigType = currentType === 'R6' ? 'R15' : 'R6';
                updateRigButtonText();
                await updateMainRenderer();
                updateAnimationDropdown();
            });
        }
        buttonForRig.style.display = mainRendererEnabled ? '' : 'none';
        updateRigButtonText();

        //create item only toggle button (renders the item without the users avatar)
        if (!buttonForItemOnly) {
            buttonForItemOnly = document.createElement('button');
            buttonForItemOnly.className =
                'enable-three-dee btn-control button-placement btn-control-md btn--width';
            buttonForItemOnly.dataset.rovalraItemRendererControl = 'true';
            buttonForItemOnly.setAttribute(
                'aria-label',
                ts('itemRender.itemOnly'),
            );
            buttonForItemOnly.title = ts('itemRender.itemOnly');
            buttonForItemOnly.style.zIndex = '2';
            buttonForItemOnly.style.color = 'var(--rovalra-main-text-color)';

            const itemOnlyIcon = Icon({
                icon: 'dot-frame-tshirt',
                filled: itemOnlyEnabled,
                size: '20px',
                material: false,
                rovalra: false,
            });
            itemOnlyIcon.setAttribute('aria-hidden', 'true');

            buttonForItemOnly.appendChild(itemOnlyIcon);

            buttonForItemOnly.addEventListener('click', () => {
                itemOnlyEnabled = !itemOnlyEnabled;
                chrome.storage.local.set({
                    marketplace3DRenderItemOnly: itemOnlyEnabled,
                });
                updateItemOnlyIcon(itemOnlyIcon);
                updateMainRenderer();
            });
        }
        buttonForItemOnly.style.display = mainRendererEnabled ? '' : 'none';
        const itemOnlyIcon = buttonForItemOnly.querySelector(
            'icon',
        ) as HTMLElement | null;
        if (itemOnlyIcon) updateItemOnlyIcon(itemOnlyIcon);

        updateAnimationDropdown();

        element.appendChild(buttonForItemOnly);
        element.appendChild(buttonForRig);
        element.appendChild(toggleAccessories);
        element.appendChild(buttonFor3d);
        observeChildren(element, () =>
            toggleDefaultButtons(mainRendererEnabled),
        );
        toggleDefaultButtons(mainRendererEnabled);
    });

    //item cards linking to catalog or bundles
    observeElement(
        'div.item-card-container',
        (element: HTMLElement) => {
            const itemLinkElement = element.querySelector(
                'a.item-card-link',
            ) as HTMLAnchorElement;
            if (!itemLinkElement) return;
            if (
                !itemLinkElement.href.includes('/catalog') &&
                !itemLinkElement.href.includes('/bundles') &&
                !itemLinkElement.href.includes('/looks')
            )
                return;

            const itemThumbContainer = element.querySelector(
                'div.item-card-thumb-container',
            ) as HTMLDivElement;
            const itemThumbnailImageContainer = element.querySelector(
                '.thumbnail-2d-container',
            ) as HTMLElement;

            if (itemLinkElement && itemThumbContainer) {
                itemThumbContainer.addEventListener('mouseenter', () => {
                    if (!hoverPreviewEnabled) return;

                    if (!startedRenderer) {
                        void startRenderer().then(async (success) => {
                            if (!success) return;
                            await loadOgAvatar();
                            if (!animationLoopStarted) {
                                animationLoopStarted = true;
                                customAnimate();
                            }
                        });
                    }

                    currentHoveredItemElement = element;
                    currentHoveredItemThumbElement = itemThumbContainer;
                    currentHoveredItemLink = itemLinkElement.href;
                    currentHoveredItemType = undefined;

                    setSceneColor(
                        itemHoverScene,
                        getItemCardColor(itemThumbContainer),
                    );

                    updateHoveredItemTypeFromThumbnail(
                        itemThumbnailImageContainer,
                    );
                });
                itemThumbContainer.addEventListener('mouseleave', (e) => {
                    if (
                        itemHoverRotateButton?.contains(
                            e.relatedTarget as HTMLElement,
                        )
                    ) {
                        return;
                    }

                    if (currentHoveredItemElement === element) {
                        removeCurrentHoveredItemData();
                    }
                });
            }
        },
        { multiple: true },
    );

    //item cards outside marketplace
    observeElement(
        '.list-item.item-card',
        (element: HTMLElement) => {
            const itemLinkElement = element.querySelector(
                'a.item-card-container',
            ) as HTMLAnchorElement;
            if (!itemLinkElement) return;
            if (
                !itemLinkElement.href.includes('/catalog') &&
                !itemLinkElement.href.includes('/bundles') &&
                !itemLinkElement.href.includes('/looks')
            )
                return;

            const itemThumbContainerContainer = element.querySelector(
                '.item-card-thumb-container',
            ) as HTMLElement;
            const itemThumbContainer = element.querySelector(
                '.item-card-thumb',
            ) as HTMLElement;
            const itemThumbnailImageContainer = element.querySelector(
                '.thumbnail-2d-container',
            ) as HTMLElement;

            if (
                itemThumbContainerContainer &&
                itemLinkElement &&
                itemThumbContainer
            ) {
                itemThumbContainerContainer.addEventListener(
                    'mouseenter',
                    () => {
                        if (!hoverPreviewEnabled) return;

                        if (!startedRenderer) {
                            void startRenderer().then(async (success) => {
                                if (!success) return;
                                await loadOgAvatar();
                                if (!animationLoopStarted) {
                                    animationLoopStarted = true;
                                    customAnimate();
                                }
                            });
                        }

                        currentHoveredItemElement = element;
                        currentHoveredItemThumbElement =
                            itemThumbContainerContainer;
                        currentHoveredItemLink = itemLinkElement.href;
                        currentHoveredItemType = undefined;

                        setSceneColor(
                            itemHoverScene,
                            getItemCardColor(itemThumbContainerContainer),
                        );

                        updateHoveredItemTypeFromThumbnail(
                            itemThumbnailImageContainer,
                        );
                    },
                );
                itemThumbContainerContainer.addEventListener(
                    'mouseleave',
                    (e) => {
                        if (
                            itemHoverRotateButton?.contains(
                                e.relatedTarget as HTMLElement,
                            )
                        ) {
                            return;
                        }

                        if (currentHoveredItemElement === element) {
                            removeCurrentHoveredItemData();
                        }
                    },
                );
            }
        },
        { multiple: true },
    );

    //recently viewed and hero unit item cards
    observeElement(
        '.rovalra-recently-viewed-item .rovalra-item-card, .rovalra-hero-unit-item .rovalra-item-card',
        (element: HTMLElement) => {
            const itemLinkElement = element.querySelector(
                'a.rovalra-item-card-link',
            ) as HTMLAnchorElement;
            const itemThumbContainer = element.querySelector(
                '.rovalra-item-thumb-container',
            ) as HTMLElement;
            if (!itemLinkElement || !itemThumbContainer) return;

            itemThumbContainer.addEventListener('mouseenter', () => {
                if (!hoverPreviewEnabled) return;

                if (!startedRenderer) {
                    void startRenderer().then(async (success) => {
                        if (!success) return;
                        await loadOgAvatar();
                        if (!animationLoopStarted) {
                            animationLoopStarted = true;
                            customAnimate();
                        }
                    });
                }

                currentHoveredItemElement = element;
                currentHoveredItemThumbElement = itemThumbContainer;
                currentHoveredItemLink = itemLinkElement.href;
                currentHoveredItemType = undefined;

                setSceneColor(
                    itemHoverScene,
                    getItemCardColor(itemThumbContainer),
                );

                updateHoveredItemTypeFromThumbnail(itemThumbContainer);
            });
            itemThumbContainer.addEventListener('mouseleave', (e) => {
                if (
                    itemHoverRotateButton?.contains(
                        e.relatedTarget as HTMLElement,
                    )
                ) {
                    return;
                }

                if (currentHoveredItemElement === element) {
                    removeCurrentHoveredItemData();
                }
            });
        },
        { multiple: true },
    );

    if (mainRendererEnabled) {
        const success = await startRenderer();
        if (success) {
            animationLoopStarted = true;
            await updateMainRenderer();
            customAnimate();
        }
    }
}

let animationLoopStarted = false;

export function init() {
    chrome.storage.onChanged.addListener((changes: any, areaName: any) => {
        if (
            areaName !== 'local' ||
            !changes.marketplace3DRenderHoverPreviewDisabled
        ) {
            return;
        }

        hoverPreviewEnabled =
            !changes.marketplace3DRenderHoverPreviewDisabled.newValue;
        if (!hoverPreviewEnabled) {
            removeCurrentHoveredItemData();
            itemHoverScene.noRect();
        }
    });

    //disable main renderer on pages that dont use it
    if (
        !window.location.href.includes('/catalog') &&
        !window.location.href.includes('/bundles') &&
        !window.location.href.includes('/looks')
    ) {
        needsMainOutfitRenderer = false;
    }

    //run feature if enabled
    chrome.storage.local.remove('marketplace3DRenderEnabled', () => {
        chrome.storage.local.get(
            {
                marketplace3DRenderEnabledV2: true,
                marketplace3DRenderActive: false,
                marketplace3DPostProcessing: false,
            },
            (result) => {
                if (result.marketplace3DPostProcessing)
                    postProcessingEnabled = true;

                if (result.marketplace3DRenderEnabledV2) {
                    mainRendererEnabled = result.marketplace3DRenderActive;
                    asyncInit();
                }
            },
        );
    });

    //update z-index for elements so theyre above renderer canvas
    const styleString = 'style'; //supress warning because i think a css file just for setting z-index is unnecessary
    const customStyle = document.createElement(styleString);
    customStyle.innerText = `
    .add-to-cart-btn-container {
        z-index: 2;
    }
    .timed-options-container {
        z-index: 2;
    }
    .restriction-icon {
        z-index: 2;
    }
    .rovalra-hover-rotate-button {
        align-items: center;
        background: rgba(25, 27, 31, 0.78);
        border: 0;
        border-radius: 50%;
        color: #fff;
        cursor: pointer;
        display: none;
        height: 32px;
        justify-content: center;
        padding: 0;
        position: fixed;
        transition:
            background-color 120ms ease,
            transform 120ms ease;
        width: 32px;
        z-index: 3;
    }
    .rovalra-hover-rotate-button svg {
        fill: currentColor;
        height: 20px;
        width: 20px;
    }
    .rovalra-hover-rotate-button:hover,
    .rovalra-hover-rotate-button:active {
        background: rgba(0, 0, 0, 0.88);
        transform: scale(1.04);
    }
    `;
    document.body.appendChild(customStyle);
}
