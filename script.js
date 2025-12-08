import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const state = {
    progress: 0,
    targetProgress: 0, 
    handX: 0,
    handY: 0,
    viewMode: 'tree',  // 'tree' 或 'gallery'
    galleryStartTime: 0
};

// --- 1. 场景初始化 ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020202);
scene.fog = new THREE.FogExp2(0x020202, 0.02);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 2, 35); 

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
container.appendChild(renderer.domElement);

// --- 2. 灯光 ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

const spotLight = new THREE.SpotLight(0xD4AF37, 800);
spotLight.position.set(20, 40, 20);
spotLight.angle = 0.6;
spotLight.penumbra = 0.5;
spotLight.castShadow = true;
scene.add(spotLight);

// --- 3. 3D 粒子系统 (InstancedMesh) ---
const PARTICLE_COUNT = 4000; 
const particleGeo = new THREE.TetrahedronGeometry(0.15, 0); 
const particleMat = new THREE.MeshStandardMaterial({
    color: 0xD4AF37, 
    roughness: 0.1,  
    metalness: 1.0,  
    emissive: 0x221100,
    emissiveIntensity: 0.2
});
const particles = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
scene.add(particles);

const particleData = [];
const dummyParticle = new THREE.Object3D();

function getConePoint(yMin, yMax, bottomRadius) {
    const y = Math.random() * (yMax - yMin) + yMin;
    const progress = (y - yMin) / (yMax - yMin);
    const radius = (1 - progress) * bottomRadius;
    const angle = Math.random() * Math.PI * 2;
    const r = radius * Math.sqrt(Math.random()); 
    return new THREE.Vector3(r * Math.cos(angle), y, r * Math.sin(angle));
}

function getSpherePoint(r) {
    const theta = Math.random() * 2 * Math.PI;
    const phi = Math.acos(2 * Math.random() - 1);
    const radius = r * Math.cbrt(Math.random());
    return new THREE.Vector3(
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.sin(phi) * Math.sin(theta),
        radius * Math.cos(phi)
    );
}

for (let i = 0; i < PARTICLE_COUNT; i++) {
    const chaos = getSpherePoint(40);
    const target = getConePoint(-12, 12, 10);
    particleData.push({
        chaosPos: chaos,
        targetPos: target,
        rotSpeed: { x: Math.random() * 0.05, y: Math.random() * 0.05 },
        scale: Math.random() * 0.5 + 0.5
    });
}

// --- 4. 装饰物 ---
const ornamentMeshes = [];
function createOrnaments(count, geometry, material, scaleBase) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const dummy = new THREE.Object3D();
    const instanceData = [];
    for (let i = 0; i < count; i++) {
        const chaos = getSpherePoint(35);
        const target = getConePoint(-10, 10, 10.5);
        instanceData.push({
            chaosPos: chaos, targetPos: target,
            rotSpeed: Math.random() * 0.02,
            randomRot: new THREE.Euler(Math.random()*Math.PI, Math.random()*Math.PI, 0),
            scale: Math.random() * 0.4 + scaleBase
        });
        dummy.position.copy(chaos);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
    }
    scene.add(mesh);
    ornamentMeshes.push({ mesh, data: instanceData });
}

createOrnaments(40, new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshStandardMaterial({ 
    color: 0xaa0000, roughness: 0.3, metalness: 0.4 
}), 0.8);
createOrnaments(50, new THREE.SphereGeometry(0.5, 16, 16), new THREE.MeshStandardMaterial({ 
    color: 0xffffff, roughness: 0.1, metalness: 0.1, emissive: 0x333333 
}), 0.6);

// --- 5. 树顶红星 ---
const starGeo = new THREE.OctahedronGeometry(1.2, 0); 
const starMat = new THREE.MeshStandardMaterial({
    color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 2,
    roughness: 0.1, metalness: 0.8
});
const starMesh = new THREE.Mesh(starGeo, starMat);
const starTargetPos = new THREE.Vector3(0, 12.5, 0);
const starChaosPos = new THREE.Vector3(0, 30, 0);
scene.add(starMesh);

// --- 6. 照片系统 ---
const PHOTO_COUNT = 12;
const photoGroup = new THREE.Group();
const photoItems = []; 

function createPolaroidTexture(image, indexLabel) {
    const cvs = document.createElement('canvas');
    cvs.width = 512; cvs.height = 640; 
    const ctx = cvs.getContext('2d');
    
    ctx.fillStyle = '#FFFFFF'; 
    ctx.fillRect(0, 0, 512, 640);
    
    if (image) {
        const aspect = image.width / image.height;
        let sx = 0, sy = 0, sw = image.width, sh = image.height;
        const targetW = 448;
        const targetH = 448;
        const targetAspect = targetW / targetH;
        if (aspect > targetAspect) {
            sw = image.height * targetAspect;
            sx = (image.width - sw) / 2;
        } else {
            sh = image.width / targetAspect;
            sy = (image.height - sh) / 2;
        }
        ctx.drawImage(image, sx, sy, sw, sh, 32, 32, targetW, targetH);
    } else {
        ctx.fillStyle = '#e5e5e5';
        ctx.fillRect(32, 32, 448, 448);
    }
    ctx.fillStyle = '#222';
    ctx.font = 'bold 30px serif';
    ctx.textAlign = 'center';
    ctx.fillText(image ? 'Memories' : `Upload ${indexLabel+1}`, 256, 580);
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    return tex;
}

const photoGeo = new THREE.PlaneGeometry(2.0, 2.4);

for (let i = 0; i < PHOTO_COUNT; i++) {
    const mat = new THREE.MeshStandardMaterial({ 
        map: createPolaroidTexture(null, i),
        side: THREE.DoubleSide,
        roughness: 0.8,
        metalness: 0.0,
        emissive: 0x111111,
    });
    const mesh = new THREE.Mesh(photoGeo, mat);
    
    const chaos = getSpherePoint(40);

    // 树上位置 (中下部，背对树干)
    const targetY = Math.random() * 6 - 8; 
    const coneFactor = (12 - targetY) / 24; 
    const rAtHeight = 10 * coneFactor;
    const r = rAtHeight + 2.0; 
    const angle = Math.PI / 2 + (Math.random() - 0.5) * Math.PI; // 前半圆
    const target = new THREE.Vector3(r * Math.cos(angle), targetY, r * Math.sin(angle));

    // 旋转：树上时背对中心
    const dummyObj = new THREE.Object3D();
    dummyObj.position.copy(target);
    dummyObj.lookAt(0, target.y, 0); 
    dummyObj.rotateY(Math.PI); 
    const targetQuaternion = dummyObj.quaternion.clone();

    // 混沌时随机旋转
    const randomRot = new THREE.Euler(Math.random(), Math.random(), Math.random());
    const startQuaternion = new THREE.Quaternion().setFromEuler(randomRot);

    // 画廊模式排队位置 (一字排开在底部)
    const spacing = 2.5;
    const rowX = (i - PHOTO_COUNT/2) * spacing + 1.25;
    const galleryBasePos = new THREE.Vector3(rowX, -6, 20);
    const galleryRot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));

    photoItems.push({
        mesh: mesh, 
        chaosPos: chaos, 
        targetPos: target,
        galleryBasePos: galleryBasePos,
        startQuaternion: startQuaternion, 
        targetQuaternion: targetQuaternion,
        galleryQuaternion: galleryRot
    });
    photoGroup.add(mesh);
}
scene.add(photoGroup);

const fileInput = document.getElementById('photo-upload');
fileInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;
    const statusHint = document.getElementById('upload-hint');
    statusHint.innerText = "Processing...";
    for (let i = 0; i < PHOTO_COUNT; i++) {
        const file = files[i % files.length];
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                const tex = createPolaroidTexture(img, i);
                if (photoItems[i]) {
                    const oldMap = photoItems[i].mesh.material.map;
                    photoItems[i].mesh.material.map = tex;
                    photoItems[i].mesh.material.emissive = new THREE.Color(0x333333);
                    photoItems[i].mesh.material.needsUpdate = true;
                    if (oldMap) oldMap.dispose();
                }
            };
        };
        reader.readAsDataURL(file);
    }
    statusHint.innerText = "Done!";
});

// --- 7. 后期处理 ---
const renderScene = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
bloomPass.threshold = 0.85; 
bloomPass.strength = 0.8;
bloomPass.radius = 0.5;
const composer = new EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);

// --- 8. AI 逻辑 ---
const video = document.getElementById('video');
const statusText = document.getElementById('status-text');

async function initAI() {
    try {
        await tf.ready();
        const model = await handpose.load();
        statusText.innerText = "ACCESS CAMERA...";
        
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 320, height: 240, facingMode: "user" }
        });
        video.srcObject = stream;
        
        video.onloadedmetadata = () => {
            video.play();
            statusText.innerText = "GESTURE CONTROL ACTIVE";
            detect(model);
        };
    } catch (e) {
        statusText.innerText = "AI FAILED (Permission/Network)";
        console.error(e);
        // 如果失败，不做任何操作，保持黑屏等待 (按用户要求)
        // 也可以选择在这里加上简单的降级动画
    }
}

async function detect(model) {
    if (video.readyState === 4) {
        const predictions = await model.estimateHands(video);
        if (predictions.length > 0) {
            const hand = predictions[0];
            const landmarks = hand.landmarks;
            const palm = landmarks[9];
            state.handX += (-1 * ((palm[0] / video.videoWidth) * 2 - 1) - state.handX) * 0.1;
            state.handY += (-1 * ((palm[1] / video.videoHeight) * 2 - 1) - state.handY) * 0.1;

            const thumb = landmarks[4];
            const index = landmarks[8];
            const pinky = landmarks[20];
            const openDist = Math.sqrt(Math.pow(thumb[0] - pinky[0], 2) + Math.pow(thumb[1] - pinky[1], 2));

            // 检测 Yeah (V字手势)
            const indexTip = landmarks[8], indexPip = landmarks[6];
            const middleTip = landmarks[12], middlePip = landmarks[10];
            const ringTip = landmarks[16], ringPip = landmarks[14];
            const isIndexUp = indexTip[1] < indexPip[1];
            const isMiddleUp = middleTip[1] < middlePip[1];
            const isRingDown = ringTip[1] > ringPip[1];

            if (isIndexUp && isMiddleUp && isRingDown) {
                // Yeah -> Gallery
                if (state.viewMode !== 'gallery') {
                    state.viewMode = 'gallery';
                    state.galleryStartTime = Date.now();
                }
            } else if (openDist > 80) {
                // Open -> Chaos
                state.targetProgress = 0;
                state.viewMode = 'tree';
            } else {
                // Fist -> Tree
                state.targetProgress = 1;
                state.viewMode = 'tree';
            }
        }
        requestAnimationFrame(() => detect(model));
    } else {
        requestAnimationFrame(() => detect(model));
    }
}

// --- 9. 动画循环 ---
const clock = new THREE.Clock();
const dummyObj = new THREE.Object3D();

function animate() {
    requestAnimationFrame(animate);
    const time = clock.getElapsedTime();
    
    // 状态插值
    state.progress += (state.targetProgress - state.progress) * 0.05;

    // 3D 粒子更新
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const d = particleData[i];
        // 位置插值
        dummyObj.position.lerpVectors(d.chaosPos, d.targetPos, state.progress);
        
        // 混沌状态漂浮
        if (state.progress < 0.5) {
            dummyObj.position.y += Math.sin(time + d.chaosPos.x) * 0.05;
        }

        // 自转
        dummyObj.rotation.x += d.rotSpeed.x;
        dummyObj.rotation.y += d.rotSpeed.y;
        
        // 缩放
        const s = d.scale * (0.5 + 0.5 * state.progress);
        dummyObj.scale.setScalar(s);

        dummyObj.updateMatrix();
        particles.setMatrixAt(i, dummyObj.matrix);
    }
    particles.instanceMatrix.needsUpdate = true;

    // 红星动画
    starMesh.position.lerpVectors(starChaosPos, starTargetPos, state.progress);
    starMesh.rotation.y = time * 0.5;
    starMesh.scale.setScalar(0.5 + 0.5 * state.progress);

    // 装饰物更新
    ornamentMeshes.forEach(group => {
        const { mesh, data } = group;
        data.forEach((item, i) => {
            dummyObj.position.lerpVectors(item.chaosPos, item.targetPos, state.progress);
            if (state.progress < 0.5) dummyObj.position.y += Math.sin(time + item.chaosPos.x) * 0.02;
            dummyObj.rotation.x = item.randomRot.x + time * item.rotSpeed;
            dummyObj.rotation.y = item.randomRot.y + time * item.rotSpeed;
            const scale = item.scale * (0.5 + 0.5 * state.progress);
            dummyObj.scale.setScalar(scale);
            dummyObj.updateMatrix();
            mesh.setMatrixAt(i, dummyObj.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
    });

    // 照片动画 (Gallery Mode)
    let activeIndex = -1;
    if (state.viewMode === 'gallery') {
        const galleryDuration = 3000; // 3秒切换
        const elapsed = Date.now() - state.galleryStartTime;
        activeIndex = Math.floor(elapsed / galleryDuration) % PHOTO_COUNT;
    }

    photoItems.forEach((item, i) => {
        let targetPos, targetQuat, targetScale;

        if (state.viewMode === 'gallery') {
            if (i === activeIndex) {
                // 激活：飞到屏幕中央，放大
                targetPos = new THREE.Vector3(0, 2, 28);
                targetQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
                targetScale = 3.0;
            } else {
                // 其他：排队
                targetPos = item.galleryBasePos;
                targetQuat = item.galleryQuaternion;
                targetScale = 0.8;
            }
        } else {
            // 树/混沌模式
            if (state.progress < 0.5) {
                targetPos = item.chaosPos;
                targetQuat = item.startQuaternion;
                targetScale = 0.5;
            } else {
                targetPos = item.targetPos;
                targetQuat = item.targetQuaternion;
                targetScale = 1.0;
            }
        }

        item.mesh.position.lerp(targetPos, 0.08);
        item.mesh.quaternion.slerp(targetQuat, 0.08);
        item.mesh.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.08);
    });

    const camX = state.handX * 10;
    const camY = 4 + state.handY * 5;
    const camZ = state.viewMode === 'gallery' ? 38 : 35;
    
    camera.position.lerp(new THREE.Vector3(camX, camY, camZ), 0.05);
    camera.lookAt(0, 2, 0);

    composer.render();
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});

// 关键修复：先启动动画，避免黑屏
animate();
initAI();