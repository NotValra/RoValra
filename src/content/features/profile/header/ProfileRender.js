import {
    observeElement,
    observeResize,
    observeChildren,
} from '../../../core/observer.js';
import { getUserIdFromUrl } from '../../../core/idExtractor.js';
import {
    injectStylesheet,
    removeStylesheet,
} from '../../../core/ui/cssInjector.js';
import { callRobloxApiJson } from '../../../core/api.js';
import { getUserAvatar } from '../../../core/apis/avatar.js';
import { createSquareButton } from '../../../core/ui/profile/header/squarebutton.js';
import { createOverlay } from '../../../core/ui/overlay.js';
import { createDropdown } from '../../../core/ui/dropdown.js';
import { createToggle } from '../../../core/ui/general/toggle.js';
import { getAssets } from '../../../core/assets.js';
import {
    handleSaveSettings,
} from '../../../core/settings/handlesettings.js';
import {
    RegisterWrappers,
    RBXRenderer,
    Instance,
    HumanoidDescriptionWrapper,
    RBX,
    Outfit,
    OutfitModel,
    BackgroundRenderer,
    Authentication,
    API,
    FLAGS,
    AnimatorWrapper,
    AnimationTrack,
    animNamesR15,
    animNamesR6,
    getExtentsForParts,
    CFrame,
    add as addVec3,
    zoomExtents,
    magnitude as magnitudeVec3,
    minus as minusVec3,
    mapNum,
    lerpCFrame,
    getHeadExtents,
    traverseRigCFrame,
} from 'roavatar-renderer';
import * as THREE from 'three';
import { safeHtml } from '../../../core/packages/dompurify.js';
import { backgroundRendererRequests } from '../../../core/utils/renderer.js';
import {
    applyFrameToHolder,
    getEnabledFrameLink,
    setFrameRenderMode,
} from '../profileFrame.js';

FLAGS.ONLINE_ASSETS = true;
FLAGS.AUDIO_ENABLED = false;

backgroundRendererRequests();

let currentRig = null;
let currentRigType = null;
let profileBackgroundRenderer = null;
const profileRenderAuthentication = new Authentication();
let emoteStopTimer = null;
let preloadedCanvas = null;
let isPreloading = false;
let globalAvatarData = null;
let globalAvatarBackgroundId = null;
let interceptedProfileData = null;
let avatarDataPromise = null;
let activeEmoteId = null;
const animationSpeed = 1;
const EFFECT_BLACK_KEY_THRESHOLD = 0.08;
const EFFECT_BLACK_KEY_SOFTNESS = 0.02;

let isAnimatePatched = false;
const raycaster = new THREE.Raycaster();
let intendedDistance = 10;
let lastAppliedDistance = 10;
let lastCameraPos = new THREE.Vector3();
let lastTargetPos = new THREE.Vector3();
let raycastFrameSkip = 0;
let raycastTargets = [];
let isRenderingPaused = false;
let currentDirectTrack = null;
let directEmoteTimer = null;
let hasMovedCamera = false;
let hasSetInitialCamera = false;
let activeProfileRenderUserId = null;
let profileRenderObserversSetup = false;
let removeRoblox3dObserver = null;
let renderContainerObserver = null;
let autoSwitchObserver = null;
let animationLoopStarted = false;
let autoSwitchedProfileUserId = null;
let profileRenderFrameSettingListener = null;
const profileFrameOverflowStyles = new Map();
const resizeObserversByContainer = new WeakMap();
const blackKeyedEffectMaterials = new WeakSet();

//used for transitioning between focusing on body and head
let headFocusDistance = 4; //distance it stops transitioning to head
let bodyFocusDistance = 6; //distance it starts transitioning to head
let bodyCenterCFrame = new CFrame(0,4,0);
let bodyHeadCFrame = new CFrame(0,4,0);

function updateProfileBackground(profileData) {
    const backgroundId =
        Number(profileData?.components?.ProfileBackground?.assetId) || null;
    if (globalAvatarBackgroundId === backgroundId) return;

    globalAvatarBackgroundId = backgroundId;
    if (profileBackgroundRenderer) {
        profileBackgroundRenderer.setBackground(backgroundId);
    }
}

function disableProfileRenderPlanes() {
    if (RBXRenderer.plane) RBXRenderer.plane.visible = false;
    if (RBXRenderer.shadowPlane) RBXRenderer.shadowPlane.visible = false;
}

window.addEventListener('rovalra-profile-platform-response', (event) => {
    interceptedProfileData = event.detail;
    updateProfileBackground(interceptedProfileData);
});

function isRoavatarEffectMaterial(material) {
    return (
        material?.isShaderMaterial &&
        typeof material.fragmentShader === 'string' &&
        material.fragmentShader.includes('uniform sampler2D uAlphaMap') &&
        material.fragmentShader.includes('varying vec3 vInstanceColor')
    );
}

function keyBlackFromEffectMaterial(material) {
    if (
        blackKeyedEffectMaterials.has(material) ||
        !isRoavatarEffectMaterial(material)
    ) {
        return;
    }

    material.fragmentShader = material.fragmentShader.replace(
        'gl_FragColor = finalColor;',
        `
    float blackKeyValue = max(max(finalColor.r, finalColor.g), finalColor.b);
    finalColor.a *= smoothstep(
        ${EFFECT_BLACK_KEY_SOFTNESS.toFixed(3)},
        ${EFFECT_BLACK_KEY_THRESHOLD.toFixed(3)},
        blackKeyValue
    );
    if (finalColor.a <= 0.001) discard;

    gl_FragColor = finalColor;`,
    );
    material.needsUpdate = true;
    blackKeyedEffectMaterials.add(material);
}

function keyBlackFromEffectMaterials() {
    const scene = RBXRenderer.getScene?.();
    if (!scene) return;

    scene.traverse((object) => {
        const materials = Array.isArray(object.material)
            ? object.material
            : [object.material];

        materials.forEach(keyBlackFromEffectMaterial);
    });
}

function constrainCamera() {
    const controls = RBXRenderer.getRendererControls();
    const camera = RBXRenderer.getRendererCamera();
    if (!controls || !camera || raycastTargets.length === 0) return;

    if (
        camera.position.equals(lastCameraPos) &&
        controls.target.equals(lastTargetPos)
    ) {
        return;
    }

    // runs the math stuff every second frame, actually reduces cpu by 50%
    raycastFrameSkip++;
    if (raycastFrameSkip % 2 !== 0) return;

    const currentCameraDistance = camera.position.distanceTo(controls.target);
    if (Math.abs(currentCameraDistance - lastAppliedDistance) > 0.001) {
        intendedDistance = currentCameraDistance;
    }

    const direction = new THREE.Vector3()
        .subVectors(camera.position, controls.target)
        .normalize();

    raycaster.set(controls.target, direction);
    raycaster.far = intendedDistance;

    const intersects = raycaster.intersectObjects(raycastTargets, false);

    let finalDistance = intendedDistance;
    if (intersects.length > 0) {
        finalDistance = Math.max(0.1, intersects[0].distance - 0.2);
    }

    camera.position
        .copy(controls.target)
        .add(direction.multiplyScalar(finalDistance));

    lastAppliedDistance = finalDistance;
    lastCameraPos.copy(camera.position);
    lastTargetPos.copy(controls.target);
}
// freecam stuff
let recenterBtnRef = null;
const movementKeys = ['w', 'a', 's', 'd', 'q', 'e'];
const keysDown = { w: false, a: false, s: false, d: false, q: false, e: false };
let isLeftMouseDown = false;

window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (key in keysDown) keysDown[key] = true;
});
window.addEventListener('keyup', (e) => {
    const key = e.key.toLowerCase();
    if (key in keysDown) keysDown[key] = false;
});
window.addEventListener('mousedown', (e) => {
    if (e.button === 0) isLeftMouseDown = true;
});
window.addEventListener('mouseup', (e) => {
    if (e.button === 0) isLeftMouseDown = false;
});

const isMoving = () => movementKeys.some((key) => keysDown[key]);
const isFreecamActive = () => isLeftMouseDown && isMoving();

function calculateControlsTargetCFrame() {
    const controls = RBXRenderer.getRendererControls();
    const distance = controls.getDistance();

    //normalize distance within range
    const time = Math.max(Math.min(mapNum(distance, headFocusDistance, bodyFocusDistance, 0, 1), 1), 0);

    const resultCF = lerpCFrame(bodyHeadCFrame, bodyCenterCFrame, time);
    return resultCF;
}

function updateControlsTargetCFrame() {
    const controls = RBXRenderer.getRendererControls();

    //calculate new target and difference
    const newTarget = calculateControlsTargetCFrame().Position;
    const oldTarget = controls.target.toArray();
    const diffTarget = minusVec3(newTarget, oldTarget);

    //apply target difference to camera position (to avoid camera rotating)
    const cameraCF = RBXRenderer.getCameraCFrame();
    cameraCF.Position = addVec3(cameraCF.Position, diffTarget);
    RBXRenderer.setCameraCFrame(cameraCF);

    //finally update target
    controls.target.set(...newTarget);
}

function resetCamera() {
    const controls = RBXRenderer.getRendererControls();
    const camera = RBXRenderer.getRendererCamera();
    if (!controls || !camera) return;

    if (currentRig) {
        //get rig extents, size and center
        const [lowerExtents, higherExtents] = getExtentsForParts(currentRig.GetDescendants(), false);
        const size = higherExtents.minus(lowerExtents);
        const centerCF = currentRig.Child("HumanoidRootPart").Prop("CFrame");

        //place camera in front of body slightly up
        let cameraCF = centerCF.clone();
        cameraCF.Position = addVec3(cameraCF.Position, [0,0.25,-1]);
        cameraCF = CFrame.lookAt(cameraCF.Position, centerCF.Position);

        //adjust distance so full character fits
        zoomExtents(cameraCF, centerCF, size, camera.fov, 1.1, "calculate");

        //adjust distances for transition between head and body focus
        const currentDistance = magnitudeVec3(minusVec3(cameraCF.Position, centerCF.Position));
        const headExtents = getHeadExtents(currentRig);
        if (headExtents) {
            const [headLowerExtents, headHigherExtents] = headExtents;
            const headSize = headHigherExtents.minus(headLowerExtents);
            const headSizeDistance = headSize.magnitude();

            headFocusDistance = Math.min(headSizeDistance, currentDistance - 1);
            bodyFocusDistance = currentDistance;
        } else {
            bodyFocusDistance = currentDistance * 2/3;
            headFocusDistance = bodyFocusDistance * 1/3;
        }

        bodyCenterCFrame = centerCF;
        bodyHeadCFrame = traverseRigCFrame(currentRig.Child("Head"), false, true); //head cframe at rest pose

        //update values in three js
        controls.target.set(...centerCF.Position);
        camera.position.set(...cameraCF.Position);
    } else {
        //default camera position if rig isnt available
        controls.target.set(0, 4, 0);
        camera.position.set(0, 4, -6);
    }
    intendedDistance = 10;
    lastAppliedDistance = 10;
    controls.update();

    hasMovedCamera = false;
    if (recenterBtnRef) {
        recenterBtnRef.style.display = 'none';
    }
}
function updateCameraSystem() {
    const camera = RBXRenderer.getRendererCamera();
    const controls = RBXRenderer.getRendererControls();
    if (!camera || !controls) return;

    controls.enablePan = false;

    if (isFreecamActive()) {
        const moveSpeed = 0.2;
        const direction = new THREE.Vector3();

        const front = new THREE.Vector3();
        camera.getWorldDirection(front);
        const right = new THREE.Vector3()
            .crossVectors(camera.up, front)
            .normalize()
            .negate();

        if (keysDown.w) direction.add(front);
        if (keysDown.s) direction.sub(front);
        if (keysDown.d) direction.add(right);
        if (keysDown.a) direction.sub(right);
        if (keysDown.e) direction.y += 1;
        if (keysDown.q) direction.y -= 1;

        if (direction.length() > 0) {
            hasMovedCamera = true;

            const delta = direction.normalize().multiplyScalar(moveSpeed);
            camera.position.add(delta);
            controls.target.add(delta);

            intendedDistance = camera.position.distanceTo(controls.target);
        }
    } else {
        constrainCamera();
    }

    if (recenterBtnRef) {
        recenterBtnRef.style.display = hasMovedCamera ? 'flex' : 'none';
    }
}
function customAnimate() {
    const controls = RBXRenderer.getRendererControls();
    const camera = RBXRenderer.getRendererCamera();

    if (controls && camera) {
        updateCameraSystem();
        updateControlsTargetCFrame();
        controls.update();
    }

    let [width, height] = RBXRenderer.resolution;
    RBXRenderer.camera.aspect = width / height;
    RBXRenderer.camera.updateProjectionMatrix();

    RBXRenderer.renderer.setRenderTarget(null);
    //keyBlackFromEffectMaterials(); RoAvatar-Renderer now uses premultiplied alpha blending so this is no longer needed
    if (RBXRenderer.firstScene.effectComposer) {
        RBXRenderer.firstScene.effectComposer.render();
    } else {
        RBXRenderer.renderer.render(RBXRenderer.scene, RBXRenderer.camera);
    }

    requestAnimationFrame(() => {
        customAnimate();
    });
}
function patchAnimateForRotation() {
    if (isAnimatePatched) return;

    RBXRenderer.animateAll = customAnimate;
    isAnimatePatched = true;
}
function getAnimatorW(rig = currentRig) {
    if (!rig) return null;
    const humanoid = rig.FindFirstChildOfClass('Humanoid');
    const animator = humanoid?.FindFirstChildOfClass('Animator');
    return animator ? new AnimatorWrapper(animator) : null;
}

async function playIdle() {
    const animatorW = getAnimatorW();
    if (animatorW) {
        animatorW.playAnimation('idle');
    }
    activeEmoteId = null;
}

async function playEmote(emoteAssetId, loop = false, durationLimit = null) {
    if (!currentRig) return false;

    if (emoteStopTimer) clearTimeout(emoteStopTimer);

    const animatorW = getAnimatorW();
    if (!animatorW) return false;

    if (activeEmoteId === emoteAssetId) {
        await playIdle();
        return false;
    }

    const animName = `emote.${emoteAssetId}`;
    await animatorW.loadAvatarAnimation(BigInt(emoteAssetId), true, loop);
    animatorW.playAnimation(animName);

    activeEmoteId = emoteAssetId;

    if (durationLimit) {
        emoteStopTimer = setTimeout(() => {
            if (activeEmoteId === emoteAssetId) playIdle();
            emoteStopTimer = null;
        }, durationLimit * 1000);
    }
    return true;
}

// Prerendering
async function loadRig(rigType) {
    if (!globalAvatarData) return;

    isRenderingPaused = true;

    const outfit = new Outfit();
    outfit.fromJson(globalAvatarData);
    outfit.playerAvatarType = rigType;

    const outfitModel = new OutfitModel();
    outfitModel.outfit = outfit;
    if (globalAvatarBackgroundId) {
        outfitModel.background = { id: globalAvatarBackgroundId };
    }

    if (!profileBackgroundRenderer) {
        profileBackgroundRenderer = new BackgroundRenderer(
            profileRenderAuthentication,
            outfitModel.background?.id,
            RBXRenderer.firstScene,
        );
        profileBackgroundRenderer.affectSceneAppearance = false;
        profileBackgroundRenderer.startAnimating();
    } else {
        profileBackgroundRenderer.setBackground(outfitModel.background?.id);
    }

    const rigUrl = chrome.runtime.getURL(`assets/Rig${rigType}.rbxm`);

    try {
        const rigResult = await API.Asset.GetRBX(rigUrl, undefined);

        if (rigResult instanceof RBX) {
            await new Promise((r) => setTimeout(r, 10));

            const newRig = rigResult.generateTree().GetChildren()[0];
            const humanoid = newRig?.FindFirstChildOfClass('Humanoid');

            if (humanoid) {
                const desc = new Instance('HumanoidDescription');
                const wrapper = new HumanoidDescriptionWrapper(desc);
                wrapper.fromOutfit(outfit);

                await new Promise((r) => requestAnimationFrame(r));
                await wrapper.applyDescription(humanoid);

                if (currentRig) {
                    currentRig.Destroy();
                }

                currentRig = newRig;

                await playIdle();

                if (currentRig.preRender) currentRig.preRender();
                RBXRenderer.addInstance(currentRig, null);
                currentRigType = rigType;

                if (rigType === 'R15' && globalAvatarData.emotes) {
                    const animatorW = getAnimatorW(currentRig);
                    for (const emote of globalAvatarData.emotes) {
                        animatorW?.loadAvatarAnimation(
                            BigInt(emote.assetId),
                            true,
                            false,
                        );
                        if (Math.random() > 0.5)
                            await new Promise((r) => setTimeout(r, 1));
                    }
                }
            }
        }
    } catch (e) {
        console.error('Rig Load Error:', e);
    } finally {
        isRenderingPaused = false;
    }
}
async function playDirectAnimation(
    animationId,
    loop = false,
    durationLimit = 5,
) {
    if (!currentRig) return;

    if (directEmoteTimer) clearTimeout(directEmoteTimer);

    if (currentDirectTrack) {
        currentDirectTrack.Stop();
    }

    try {
        const url = `https://assetdelivery.roblox.com/v1/asset/?id=${animationId}`;
        const assetResult = await API.Asset.GetRBX(url, undefined);

        let root;
        try {
            root = assetResult.generateTree();
        } catch (e) {
            root = assetResult;
        }

        let animInstance = root.GetChildren()[0];
        if (animInstance.className !== 'KeyframeSequence') {
            animInstance =
                animInstance.FindFirstChildOfClass('KeyframeSequence');
        }
        if (!animInstance) return;

        let maxTime = 0;
        animInstance.GetChildren().forEach((kf) => {
            if (kf.className === 'Keyframe') {
                const time = kf.Prop('Time') || 0;
                if (time > maxTime) maxTime = time;

                const poses = kf.GetChildren();
                const hrpPose = poses.find(
                    (p) => p.Prop('Name') === 'HumanoidRootPart',
                );
                const torsoPose = poses.find((p) => p.Prop('Name') === 'Torso');

                if (torsoPose) {
                    poses.forEach((p) => {
                        if (
                            p.className === 'Pose' &&
                            p !== torsoPose &&
                            p !== hrpPose
                        ) {
                            p.parent = torsoPose;
                        }
                    });
                }
            }
        });

        const track = new AnimationTrack();
        track.loadAnimation(currentRig, animInstance);
        track.length = maxTime;
        track.looped = loop;
        track.shouldUpdateMotors = true;

        track.Play(1, 1);

        currentDirectTrack = track;
        activeEmoteId = animationId;

        if (loop && durationLimit) {
            directEmoteTimer = setTimeout(() => {
                if (currentDirectTrack === track) {
                    currentDirectTrack.Stop(0);
                    const animatorW = getAnimatorW();
                    if (animatorW) {
                        animatorW.playAnimation('idle', 0);
                    }
                    currentDirectTrack = null;
                    activeEmoteId = null;
                    directEmoteTimer = null;
                }
            }, durationLimit * 1000);
        }
    } catch (e) {
        console.error('Direct Animation Error:', e);
    }
}
// Emote menu
async function createEmoteRadialMenu(emotesData, onSelect) {
    injectStylesheet('css/profileRender.css', 'rovalra-profile-render-css');

    const container = document.createElement('div');
    container.className = 'emotes-radial-menu-wrapper';

    const assetIds = emotesData.map((e) => e.assetId);
    let thumbMap = {};
    if (assetIds.length > 0) {
        try {
            const thumbResponse = await callRobloxApiJson({
                subdomain: 'thumbnails',
                endpoint: `/v1/assets?assetIds=${assetIds.join(',')}&size=150x150&format=Webp&isCircular=false`,
            });
            thumbResponse.data.forEach((item) => {
                thumbMap[item.targetId] = item.imageUrl;
            });
        } catch (e) {
            console.error(e);
        }
    }

    container.innerHTML = `
        <div class="emotes-radial-menu">
            <div class="emotes-radial-background-layer">
                <div class="emotes-radial-img"></div>
                <div class="text-emphasis emotes-radial-middle-text">Choose an emote to play</div>
            </div>
            <div class="emotes-radial-slices"></div>
        </div>
    `;

    const sliceParent = container.querySelector('.emotes-radial-slices');
    const middleText = container.querySelector('.emotes-radial-middle-text');

    const radius = 145;
    const centerX = 210;
    const centerY = 210;

    for (let i = 0; i < 8; i++) {
        const slotNumber = i + 1;
        const emote = emotesData.find((e) => e.position === slotNumber);
        const angle = (i * 45 - 90) * (Math.PI / 180);
        const x = centerX + radius * Math.cos(angle);
        const y = centerY + radius * Math.sin(angle);

        const sliceDiv = document.createElement('div');
        sliceDiv.className = 'emotes-radial-slice-container';
        sliceDiv.style.left = `${x}px`;
        sliceDiv.style.top = `${y}px`;

        const hasEmote = !!emote;
        const thumbUrl = hasEmote ? thumbMap[emote.assetId] : '';
        const emoteName = hasEmote ? emote.assetName : 'Empty Slot';

        sliceDiv.innerHTML = `
            <div class="emotes-radial-button ${!hasEmote ? 'slice-disabled' : ''}">
                <div class="emotes-radial-icon">
                    <div class="emotes-radial-thumb">
                        <span class="thumbnail-2d-container emotes-radial-thumbnail">
                            ${hasEmote ? `<img src="${thumbUrl}" alt="">` : ''}
                        </span>
                    </div>
                </div>
                <div class="emotes-radial-index">${slotNumber}</div>
            </div>
        `; //Verified
        // Should be safe since this doesnt have a emote name added into the html and using safeHtml or dompurify here may break thumbnail urls

        if (hasEmote) {
            sliceDiv.addEventListener(
                'mouseenter',
                () => (middleText.textContent = emoteName),
            );
            sliceDiv.addEventListener(
                'mouseleave',
                () => (middleText.textContent = 'Choose an emote to play'),
            );
            sliceDiv.addEventListener('click', () => onSelect(emote));
        }
        sliceParent.appendChild(sliceDiv);
    }
    return container;
}

async function injectCustomButtons(toggleButton) {
    if (
        !globalAvatarData ||
        toggleButton.querySelector('.rovalra-custom-controls')
    )
        return;

    const controlsWrapper = document.createElement('div');
    controlsWrapper.className = 'rovalra-custom-controls';

    Object.assign(controlsWrapper.style, {
        display: 'flex',
        gap: '5px',
        alignItems: 'center',
        position: 'absolute',
        bottom: '0px',
        right: '800px',
        zIndex: '100',
        pointerEvents: 'auto',
    });

    toggleButton.style.overflow = 'visible';
    const assets = getAssets();

    const recenterBtn = createSquareButton({
        content: 'Recenter',
        width: 'auto',
        fontSize: '12px',
    });
    recenterBtn.style.display = 'none';
    recenterBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        resetCamera();
    });
    recenterBtnRef = recenterBtn;
    controlsWrapper.appendChild(recenterBtn);

    const R6_DEFAULT_EMOTES = [
        { assetId: 128777973, assetName: 'Wave', position: 1, loop: false },
        { assetId: 128853357, assetName: 'Point', position: 2, loop: false },
        { assetId: 182435998, assetName: 'Dance 1', position: 3, loop: true },
        { assetId: 182436842, assetName: 'Dance 2', position: 4, loop: true },
        { assetId: 182436935, assetName: 'Dance 3', position: 5, loop: true },
        { assetId: 129423131, assetName: 'Laugh', position: 6, loop: false },
        { assetId: 129423030, assetName: 'Cheer', position: 7, loop: false },
    ];

    let emotesToShow = [];
    if (currentRigType === 'R6') {
        emotesToShow = R6_DEFAULT_EMOTES;
    } else if (globalAvatarData.emotes?.length > 0) {
        emotesToShow = globalAvatarData.emotes;
    }

    if (emotesToShow.length > 0) {
        const emoteIconContainer = document.createElement('div');
        emoteIconContainer.innerHTML = decodeURIComponent(
            assets.Emotes.split(',')[1],
        ); //verified
        const emoteIcon = emoteIconContainer.querySelector('svg');
        emoteIcon.style.width = '24px';
        emoteIcon.style.height = '24px';
        emoteIcon.style.fill = 'var(--rovalra-main-text-color)';

        const emoteBtn = createSquareButton({
            content: emoteIcon,
            width: 'auto',
            fontSize: '12px',
        });

        emoteBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            let emotesToShow = [];
            if (currentRigType === 'R6') {
                emotesToShow = R6_DEFAULT_EMOTES;
            } else if (globalAvatarData.emotes?.length > 0) {
                emotesToShow = globalAvatarData.emotes;
            }

            if (emotesToShow.length === 0) {
                return;
            }

            const radialContent = await createEmoteRadialMenu(
                emotesToShow,
                async (emote) => {
                    if (currentRigType === 'R6') {
                        await playDirectAnimation(emote.assetId, emote.loop, 5);
                    } else {
                        await playEmote(emote.assetId, false, 10);
                    }
                    overlayHandle.close();
                },
            );

            const overlayHandle = createOverlay({
                title: 'Emotes',
                bodyContent: radialContent,
                maxWidth: '450px',
                overflowVisible: true,
                showLogo: true,
                onClose: () => removeStylesheet('rovalra-profile-render-css'),
            });
        });
        controlsWrapper.appendChild(emoteBtn);
    }

    const settingsIconContainer = document.createElement('div');
    settingsIconContainer.innerHTML = decodeURIComponent(
        assets.settings.split(',')[1],
    ); // Verified
    const settingsIcon = settingsIconContainer.querySelector('svg');
    settingsIcon.style.width = '24px';
    settingsIcon.style.height = '24px';
    settingsIcon.style.fill = 'var(--rovalra-main-text-color)';

    const settingsBtn = createSquareButton({
        content: settingsIcon,
        width: 'auto',
        fontSize: '12px',
    });

    settingsBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const contentContainer = document.createElement('div');
        Object.assign(contentContainer.style, {
            display: 'flex',
            flexDirection: 'column',
            gap: '15px',
            padding: '5px',
        });

        const animSection = document.createElement('div');
        animSection.innerHTML =
            '<div class="text-label-small" style="margin-bottom:5px; color:var(--rovalra-secondary-text-color);">Animations</div>';

        const updateAnimationDropdown = () => {
            const existingDropdown = animSection.querySelector(
                '.rovalra-dropdown-container',
            );
            if (existingDropdown) existingDropdown.remove();

            let animItems = [];
            const excludedAnims = [
                'toolnone',
                'idle',
                'sit',
                'swimidle',
                'toolslash',
                'toollunge',
                'mood',
            ];

            if (currentRigType === 'R6') {
                const defaultAnims = animNamesR6;
                animItems = Object.keys(defaultAnims)
                    .map((animName) => {
                        if (
                            excludedAnims.includes(animName) ||
                            animName.startsWith('dance')
                        )
                            return null;
                        return {
                            label:
                                animName.charAt(0).toUpperCase() +
                                animName.slice(1),
                            value: animName,
                        };
                    })
                    .filter(Boolean);
            } else {
                const defaultAnims = animNamesR15;
                const animAssets = globalAvatarData.assets.filter((a) =>
                    a.assetType.name.includes('Animation'),
                );
                const animItemsMap = new Map();

                Object.keys(defaultAnims).forEach((animName) => {
                    if (
                        !excludedAnims.includes(animName) &&
                        !animName.startsWith('dance')
                    ) {
                        animItemsMap.set(animName, {
                            label:
                                animName.charAt(0).toUpperCase() +
                                animName.slice(1),
                            value: animName,
                        });
                    }
                });

                animAssets.forEach((asset) => {
                    const animName = String(
                        asset.assetType.name
                            .toLowerCase()
                            .replace('animation', ''),
                    );
                    if (
                        !excludedAnims.includes(animName) &&
                        !animName.startsWith('dance')
                    ) {
                        animItemsMap.set(animName, {
                            label: asset.assetType.name.replace(
                                'Animation',
                                '',
                            ),
                            value: animName,
                        });
                    }
                });
                animItems = Array.from(animItemsMap.values());
            }
            const { element: dropdownElement } = createDropdown({
                items: [{ label: 'Idle', value: 'idle' }, ...animItems],
                initialValue: 'idle',
                onValueChange: (value) => {
                    const animatorW = getAnimatorW();
                    if (animatorW) {
                        if (value === 'idle') playIdle();
                        else {
                            animatorW.playAnimation(value);
                            activeEmoteId = null;
                        }
                    }
                },
            });
            dropdownElement.style.width = '100%';
            animSection.appendChild(dropdownElement);
        };

        const rigSection = document.createElement('div');
        rigSection.innerHTML =
            '<div class="text-label-small" style="margin-bottom:5px; color:var(--rovalra-secondary-text-color);">Rig Type</div>';
        const rigButtons = document.createElement('div');
        rigButtons.style.display = 'flex';
        rigButtons.style.gap = '10px';
        ['R6', 'R15'].forEach((type) => {
            const btn = document.createElement('button');
            btn.className =
                currentRigType === type ? 'btn-primary-sm' : 'btn-secondary-sm';
            btn.textContent = type;
            btn.style.flex = '1';
            btn.onclick = async () => {
                if (currentRigType === type) return;
                Array.from(rigButtons.children).forEach(
                    (b) => (b.className = 'btn-secondary-sm'),
                );
                btn.className = 'btn-primary-sm';
                await loadRig(type);
                updateAnimationDropdown();
            };
            rigButtons.appendChild(btn);
        });
        rigSection.appendChild(rigButtons);
        contentContainer.appendChild(rigSection);
        updateAnimationDropdown();
        contentContainer.appendChild(animSection);

        const settings = await chrome.storage.local.get([
            'rendererDeveloperToggles',
        ]);

        if (settings.rendererDeveloperToggles) {
            const devSection = document.createElement('div');
            devSection.innerHTML =
                '<div class="text-label-small" style="margin-bottom:5px; color:var(--rovalra-secondary-text-color);">Developer</div>';
            const skeletonRow = document.createElement('div');
            Object.assign(skeletonRow.style, {
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
            });
            const label = document.createElement('span');
            label.textContent = 'Show Skeleton Helper';
            label.className = 'text-label-small';
            label.style.color = 'var(--rovalra-main-text-color)';

            const toggle = createToggle({
                checked: FLAGS.SHOW_SKELETON_HELPER,
                onChange: (checked) => {
                    FLAGS.SHOW_SKELETON_HELPER = checked;
                    loadRig(currentRigType);
                },
            });
            skeletonRow.appendChild(label);
            skeletonRow.appendChild(toggle);

            devSection.appendChild(skeletonRow);
            contentContainer.appendChild(devSection);
        }

        createOverlay({
            title: 'Render Settings',
            bodyContent: contentContainer,
            maxWidth: '400px',
            overflowVisible: true,
            showLogo: true,
        });
    });

    controlsWrapper.appendChild(settingsBtn);

    toggleButton.prepend(controlsWrapper);
}
// Rendering loop
function startAnimationLoop() {
    if (animationLoopStarted) return;
    animationLoopStarted = true;

    const fpsLimit = 60;
    const interval = 1000 / fpsLimit;
    let lastRenderTime = performance.now();

    const animate = (currentTime) => {
        requestAnimationFrame(animate);
        if (isRenderingPaused) return;

        const delta = currentTime - lastRenderTime;
        if (delta >= interval) {
            const deltaTime = (1 / fpsLimit) * animationSpeed;
            const animatorW = getAnimatorW();

            if (currentDirectTrack) {
                const hasReachedEnd = currentDirectTrack.tick(deltaTime);

                if (
                    !currentDirectTrack.looped &&
                    hasReachedEnd &&
                    !currentDirectTrack._isStopping
                ) {
                    currentDirectTrack.Stop(0);
                    currentDirectTrack._isStopping = true;

                    if (animatorW) {
                        animatorW.playAnimation('idle', 0);
                    }

                    currentDirectTrack = null;
                    activeEmoteId = null;
                }

                if (
                    currentDirectTrack &&
                    (currentDirectTrack._isStopping ||
                        currentDirectTrack.weight <= 0.01)
                ) {
                    currentDirectTrack = null;
                    activeEmoteId = null;
                }
            } else if (currentRig) {
                animatorW?.renderAnimation(deltaTime);
            }

            if (currentRig) {
                if (currentRig.preRender) currentRig.preRender();
                RBXRenderer.addInstance(
                    currentRig,
                    profileRenderAuthentication,
                );
            }
            lastRenderTime = currentTime - (delta % interval);
        }
    };
    requestAnimationFrame(animate);
}
function setupDefaultLighting(scene) {
    scene.background = RBXRenderer.backgroundTransparent
        ? null
        : new THREE.Color(RBXRenderer.backgroundColorHex);
    if (RBXRenderer.plane) raycastTargets = [RBXRenderer.plane];

    scene.children
        .filter((obj) => obj.isLight)
        .forEach((light) => scene.remove(light));

    scene.add(new THREE.AmbientLight(0xffffff, 1.2));
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.5);
    directionalLight.position.set(-5, 15, -8);
    directionalLight.castShadow = true;
    scene.add(directionalLight);

    disableProfileRenderPlanes();
    scene.fog = null;
}

function resetProfileRenderState() {
    if (emoteStopTimer) {
        clearTimeout(emoteStopTimer);
        emoteStopTimer = null;
    }
    if (directEmoteTimer) {
        clearTimeout(directEmoteTimer);
        directEmoteTimer = null;
    }
    if (currentDirectTrack) {
        currentDirectTrack.Stop(0);
        currentDirectTrack = null;
    }
    if (currentRig) {
        currentRig.Destroy();
        currentRig = null;
    }
    if (profileBackgroundRenderer) {
        profileBackgroundRenderer.destroy();
        profileBackgroundRenderer = null;
    }
    if (preloadedCanvas) {
        preloadedCanvas.style.visibility = 'hidden';
    }

    currentRigType = null;
    globalAvatarData = null;
    globalAvatarBackgroundId = null;
    interceptedProfileData = null;
    avatarDataPromise = null;
    isPreloading = false;
    activeEmoteId = null;
    recenterBtnRef = null;
    intendedDistance = 15;
    lastAppliedDistance = 15;
    lastCameraPos = new THREE.Vector3();
    lastTargetPos = new THREE.Vector3();
    raycastFrameSkip = 0;
    raycastTargets = [];
    isRenderingPaused = false;
    hasMovedCamera = false;
    hasSetInitialCamera = false;
    autoSwitchedProfileUserId = null;
}

function getActiveAvatarPromise() {
    const userId = activeProfileRenderUserId || getUserIdFromUrl();
    if (!userId) return Promise.resolve(null);

    return preloadAvatar(userId);
}

async function preloadAvatar(userId = getUserIdFromUrl()) {
    if (!userId) return null;
    const requestedUserId = String(userId);

    if (activeProfileRenderUserId !== requestedUserId) {
        activeProfileRenderUserId = requestedUserId;
        resetProfileRenderState();
    }

    if (avatarDataPromise) return avatarDataPromise;

    avatarDataPromise = (async () => {
        if (isPreloading) return;
        isPreloading = true;

        if (!requestedUserId) {
            isPreloading = false;
            return null;
        }

        try {
            const [settings, avatarData] = await Promise.all([
                chrome.storage.local.get([
                    'profileRenderRotateEnabled',
                    'profile3DRenderBypassCheck',
                ]),
                getUserAvatar(requestedUserId),
            ]);

            if (activeProfileRenderUserId !== requestedUserId) return null;

            globalAvatarData = avatarData;
            updateProfileBackground(interceptedProfileData);

            await new Promise((r) => setTimeout(r, 0));
            if (activeProfileRenderUserId !== requestedUserId) return null;

            if (!preloadedCanvas) {
                RegisterWrappers();
                patchAnimateForRotation();
                const setupSuccess = await RBXRenderer.fullSetup(true, true);

                if (!setupSuccess || RBXRenderer.failedToCreate) {
                    const setupError =
                        RBXRenderer.error ||
                        'WebGL 2 is disabled or your graphics card doesnt support it.';

                    if (!settings.profile3DRenderBypassCheck) {
                        await handleSaveSettings(
                            'profile3DRenderEnabled',
                            false,
                        );
                        await chrome.storage.local.set({
                            profile3DRenderForceDisabled: true,
                        });
                    }
                    isPreloading = false;
                    avatarDataPromise = null;
                    throw new Error(setupError);
                }
                await chrome.storage.local.remove(
                    'profile3DRenderForceDisabled',
                );

                disableProfileRenderPlanes();

                RBXRenderer.setBackgroundTransparent(true);
                preloadedCanvas = RBXRenderer.getRendererElement();
                preloadedCanvas.classList.add('rovalra-canvas');
                Object.assign(preloadedCanvas.style, {
                    width: '100%',
                    height: '100%',
                    outline: 'none',
                    visibility: 'hidden',
                });
                startAnimationLoop();
            }

            await new Promise((r) => setTimeout(r, 10));

            if (activeProfileRenderUserId !== requestedUserId) return null;

            await loadRig(globalAvatarData.playerAvatarType);

            if (!hasSetInitialCamera) {
                resetCamera();
                hasSetInitialCamera = true;
            }

            if (preloadedCanvas) {
                preloadedCanvas.style.visibility = 'visible';
            }

            await new Promise((r) => setTimeout(r, 0));

            const scene = RBXRenderer.getScene();
            const camera = RBXRenderer.getRendererCamera();
            const controls = RBXRenderer.getRendererControls();

            if (controls) {
                controls.autoRotate = !!settings.profileRenderRotateEnabled;
                controls.autoRotateSpeed = 1.0;
                controls.rotateSpeed = 0.5;
            }

            setupDefaultLighting(scene);

            if (camera) {
                camera.far = 100;
                camera.updateProjectionMatrix();
            }

            profileBackgroundRenderer?.setBackground(globalAvatarBackgroundId);

            return globalAvatarData;
        } catch (err) {
            console.error('RoValra Preload Error:', err);
            avatarDataPromise = null;
            throw err;
        } finally {
            isPreloading = false;
        }
    })();
    return avatarDataPromise;
}

async function attachPreloadedAvatar(container) {
    if (container.dataset.rovalraRendered) return;
    container.dataset.rovalraRendered = 'true';
    Object.assign(container.style, {
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'visible',
    });

    const profileHolder = container.closest('.thumbnail-holder-position');
    setFrameRenderMode(profileHolder, true);
    allowProfileFrameBleed(container);
    syncProfileRenderFrame(container);

    const twoDContainer = document.querySelector(
        '.thumbnail-holder-position .thumbnail-2d-container',
    );
    if (twoDContainer) {
        twoDContainer.style.display = 'none';
    }

    const avatarPromise = getActiveAvatarPromise();

    avatarPromise.catch((err) => {
        container.innerHTML = '';
        const errorContainer = document.createElement('div');
        errorContainer.style.cssText =
            'display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; color: var(--rovalra-secondary-text-color); padding: 20px; text-align: center; font-size: 12px;';
        errorContainer.innerHTML = safeHtml`<span style="font-size: 24px; margin-bottom: 8px;">⚠️</span><div style="font-weight:600; margin-bottom:4px;">3D Renderer Error</div><div>${err.message}</div>`; // Verified
        container.appendChild(errorContainer);
        if (twoDContainer) {
            twoDContainer.style.display = '';
        }
    });

    const ensureCanvasAttached = () => {
        if (preloadedCanvas) {
            if (!container.contains(preloadedCanvas)) {
                container.appendChild(preloadedCanvas);
            }

            resizeObserversByContainer.get(container)?.unobserve();
            const resizeObserver = observeResize(container, () => {
                RBXRenderer.setRendererSize(
                    container.clientWidth || 420,
                    container.clientHeight || 420,
                );
            });
            resizeObserversByContainer.set(container, resizeObserver);
            return true;
        }
        return false;
    };

    if (!ensureCanvasAttached()) {
        const checkInterval = setInterval(() => {
            if (ensureCanvasAttached()) clearInterval(checkInterval);
        }, 50);

        avatarPromise.finally(() => clearInterval(checkInterval));
    }
}

function allowProfileFrameBleed(container) {
    let element = container;
    for (let depth = 0; depth < 8 && element; depth += 1) {
        const computedStyle = window.getComputedStyle(element);
        if (computedStyle.overflow !== 'visible') {
            if (!profileFrameOverflowStyles.has(element)) {
                profileFrameOverflowStyles.set(element, element.style.overflow);
            }
            element.style.overflow = 'visible';
        }

        if (element.classList.contains('profile-avatar-left')) break;
        element = element.parentElement;
    }
}

function restoreProfileFrameBleed() {
    for (const [element, overflow] of profileFrameOverflowStyles) {
        if (overflow) element.style.overflow = overflow;
        else element.style.removeProperty('overflow');
    }
    profileFrameOverflowStyles.clear();
}

async function syncProfileRenderFrame(container) {
    const frameLink = await getEnabledFrameLink(
        activeProfileRenderUserId || getUserIdFromUrl(),
    );
    if (!container.isConnected) return;

    container.style.overflow = 'visible';
    applyFrameToHolder(container, frameLink, { mountDirectly: true });
}

function syncProfileRenderFrames() {
    document
        .querySelectorAll('.thumbnail-holder-position .thumbnail-3d-container')
        .forEach((container) => syncProfileRenderFrame(container));
}

function setupProfileRenderObservers() {
    if (profileRenderObserversSetup) return;
    profileRenderObserversSetup = true;

    profileRenderFrameSettingListener = (event) => {
        if (event.detail?.name === 'profileFrameEnabled') {
            syncProfileRenderFrames();
        }
    };
    document.addEventListener(
        'rovalra:settingSaved',
        profileRenderFrameSettingListener,
    );

    injectStylesheet('css/thumbnailholder.css', 'rovalra-thumbnail-holder-css');

    removeRoblox3dObserver = observeElement(
        '.thumbnail-holder-position .thumbnail-3d-container > canvas:not(.rovalra-canvas), .thumbnail-holder-position .thumbnail-3d-container > .placeholder-generated-image',
        (elementToRemove) => {
            elementToRemove.remove();
        },
        { multiple: true },
    );

    renderContainerObserver = observeElement(
        '.thumbnail-holder-position .thumbnail-3d-container, .avatar-toggle-button',
        (element) => {
            if (element.classList.contains('thumbnail-3d-container')) {
                attachPreloadedAvatar(element);
            } else if (element.classList.contains('avatar-toggle-button')) {
                const updateButtons = () => {
                    element.querySelectorAll('button').forEach((btn) => {
                        btn.style.backgroundColor =
                            'var(--rovalra-container-background-color)';
                    });
                };
                updateButtons();
                observeChildren(element, updateButtons);
                getActiveAvatarPromise().then((data) => {
                    if (data) injectCustomButtons(element);
                });
            }
        },
        { multiple: true },
    );

    autoSwitchObserver = observeElement(
        'button.foundation-web-button',
        (button) => {
            if (autoSwitchedProfileUserId === activeProfileRenderUserId) return;

            if (button.textContent.trim() === '3D') {
                if (
                    document.querySelector(
                        '.thumbnail-holder-position .thumbnail-2d-container',
                    )
                ) {
                    button.click();
                }
                autoSwitchedProfileUserId = activeProfileRenderUserId;
            }
        },
        { multiple: true },
    );
}

function refreshProfileRenderDomForCurrentUser() {
    document
        .querySelectorAll('.thumbnail-holder-position .thumbnail-3d-container')
        .forEach((container) => {
            delete container.dataset.rovalraRendered;
            attachPreloadedAvatar(container);
        });

    document.querySelectorAll('.avatar-toggle-button').forEach((element) => {
        element.querySelector('.rovalra-custom-controls')?.remove();
        getActiveAvatarPromise().then((data) => {
            if (data) injectCustomButtons(element);
        });
    });
}

function teardownProfileRenderObservers() {
    if (!profileRenderObserversSetup) return;

    removeRoblox3dObserver?.disconnect();
    renderContainerObserver?.disconnect();
    autoSwitchObserver?.disconnect();
    if (profileRenderFrameSettingListener) {
        document.removeEventListener(
            'rovalra:settingSaved',
            profileRenderFrameSettingListener,
        );
        profileRenderFrameSettingListener = null;
    }
    document
        .querySelectorAll('.thumbnail-holder-position .thumbnail-3d-container')
        .forEach((container) => applyFrameToHolder(container, null));
    document
        .querySelectorAll('.thumbnail-holder-position')
        .forEach((holder) => setFrameRenderMode(holder, false));
    restoreProfileFrameBleed();
    removeRoblox3dObserver = null;
    renderContainerObserver = null;
    autoSwitchObserver = null;
    profileRenderObserversSetup = false;
    removeStylesheet('rovalra-thumbnail-holder-css');
}

export function init() {
    FLAGS.ENABLE_API_MESH_CACHE = false;
    FLAGS.ENABLE_API_RBX_CACHE = false;

    const userId = getUserIdFromUrl();
    if (!userId) {
        teardownProfileRenderObservers();
        activeProfileRenderUserId = null;
        resetProfileRenderState();
        return;
    }

    if (activeProfileRenderUserId !== String(userId)) {
        activeProfileRenderUserId = String(userId);
        resetProfileRenderState();
    }

    chrome.storage.local.get(
        { profile3DRenderEnabled: true, profile3DRenderForceDisabled: false, profile3DRenderPostProcessing: false },
        (result) => {
            if (activeProfileRenderUserId !== String(userId)) return;

            if (result.profile3DRenderForceDisabled) {
                try {
                    const canvas = document.createElement('canvas');
                    if (canvas.getContext('webgl2')) {
                        chrome.storage.local.remove(
                            'profile3DRenderForceDisabled',
                        );
                    }
                } catch (e) {}
            }

            if (result.profile3DRenderPostProcessing) FLAGS.USE_POST_PROCESSING = true;

            if (result.profile3DRenderEnabled) {
                setupProfileRenderObservers();
                refreshProfileRenderDomForCurrentUser();
            } else {
                teardownProfileRenderObservers();
                resetProfileRenderState();
            }
        },
    );
}
