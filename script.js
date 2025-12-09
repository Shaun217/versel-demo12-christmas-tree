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
// 稍微降低雾的浓度，让远处的彩色粒子更清晰一点
scene.fog = new THREE.FogExp2(0x020202, 0.015);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 2, 35);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
container.appendChild(renderer.domElement);

// --- 2. 灯光 ---
// 环境光稍微调暗一点点，增加对比度
const ambientLight = new THREE.AmbientLight(0xffffff, 1.0);
scene.add(ambientLight);

const spotLight = new THREE.SpotLight(0xffd700, 1500);
spotLight.position.set(20, 40, 20);
spotLight.angle = 0.6;
spotLight.penumbra = 0.5;
spotLight.castShadow = true;
scene.add(spotLight);

// 增加一个冷色调的点光源，照亮绿色部分
const pointLightGreen = new THREE.PointLight(0x44ffaa, 500, 60);
pointLightGreen.position.set(-20, 10, -10);
scene.add(pointLightGreen);

const pointLightWarm = new THREE.PointLight(0xffaa00, 300, 50);
pointLightWarm.position.set(0, -10, 10);
scene.add(pointLightWarm);

// --- 3. 3D 粒子系统 (修改：拆分为金、绿双色系统) ---

// 【修改点 1：定义双色数量】总量保持在 4000 左右
const GOLD_COUNT = 2800;
const GREEN_COUNT = 1200;

// 共用几何体
const particleGeo = new THREE.SphereGeometry(0.25, 8, 8);

// 【修改点 2：定义双色材质】
// 金色材质 (保持上次优化的低亮度参数)
const goldMat = new THREE.MeshPhongMaterial({
    color: 0xffd700, emissive: 0xffaa00, emissiveIntensity: 0.15,
    specular: 0x666666, shininess: 30, flatShading: false
});

// 绿色材质 (森林绿，低光泽，模拟树叶)
const greenMat = new THREE.MeshPhongMaterial({
    color: 0x0f5c0f,      // 深森林绿
    emissive: 0x003300,   // 微弱的深绿自发光
    emissiveIntensity: 0.1,
    specular: 0x222222,   // 暗淡的高光
    shininess: 10,        // 低光泽度，偏亚光
    flatShading: false
});

// 【修改点 3：创建两个 InstancedMesh】
const goldParticles = new THREE.InstancedMesh(particleGeo, goldMat, GOLD_COUNT);
const greenParticles = new THREE.InstancedMesh(particleGeo, greenMat, GREEN_COUNT);
scene.add(goldParticles);
scene.add(greenParticles);

// 分离的数据数组
const goldData = [];
const greenData = [];
const dummyParticle = new THREE.Object3D();

// --- 辅助函数 ---
function getConePoint(yMin, yMax, bottomRadius) {
    const y = Math.random() * (yMax - yMin) + yMin;
    const progress = (y - yMin) / (yMax - yMin);
    const radius = (1 - progress) * bottomRadius;
    const angle = Math.random() * Math.PI * 2;
    // 稍微修改分布，让内部更密集一点
    const r = radius * Math.pow(Math.random(), 0.8);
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

// 【修改点 4：数据生成函数】
function initParticleData(count, targetArray, isGreen) {
    for (let i = 0; i < count; i++) {
        const chaos = getSpherePoint(45); // 分散范围稍微扩大一点
        // 绿色粒子稍微往树的内部和下部集中一点点，金色往外一点
        const bottomRadius = isGreen ? 9.5 : 10.5;
        const yMin = isGreen ? -13 : -12;
        const target = getConePoint(yMin, 12, bottomRadius);

        targetArray.push({
            chaosPos: chaos,
            targetPos: target,
            rotSpeed: { x: Math.random() * 0.05, y: Math.random() * 0.05 },
            // 绿色粒子平均稍微小一点点
            scaleBase: isGreen ? (Math.random() * 0.4 + 0.4) : (Math.random() * 0.5 + 0.5)
        });
    }
}

// 初始化两种数据
initParticleData(GOLD_COUNT, goldData, false);
initParticleData(GREEN_COUNT, greenData, true);


// --- 4. 装饰物 (保持不变) ---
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

createOrnaments(40, new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshPhongMaterial({
    color: 0xff0000, emissive: 0x330000, specular: 0xffffff, shininess: 50
}), 0.8);
createOrnaments(50, new THREE.SphereGeometry(0.5, 16, 16), new THREE.MeshPhongMaterial({
    color: 0xffffff, emissive: 0x444444, specular: 0xffffff, shininess: 100
}), 0.6);

// --- 5. 树顶红星 (保持不变) ---
const starGeo = new THREE.OctahedronGeometry(1.2, 0);
const starMat = new THREE.MeshStandardMaterial({
    color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 2,
    roughness: 0.1, metalness: 0.8
});
const starMesh = new THREE.Mesh(starGeo, starMat);
const starTargetPos = new THREE.Vector3(0, 12.5, 0);
const starChaosPos = new THREE.Vector3(0, 30, 0);
scene.add(starMesh);

// --- 6. 照片系统 (保持上次修改后的状态：小尺寸) ---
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
        emissive: 0x222222,
    });
    const mesh = new THREE.Mesh(photoGeo, mat);

    const chaos = getSpherePoint(40);
    const targetY = Math.random() * 9 - 3;
    const coneFactor = (12 - targetY) / 24;
    const r = 10 * coneFactor + 2.0;
    const angle = Math.PI / 2 + (Math.random() - 0.5) * Math.PI;
    const target = new THREE.Vector3(r * Math.cos(angle), targetY, r * Math.sin(angle));

    const dummyObj = new THREE.Object3D();
    dummyObj.position.copy(target);
    dummyObj.lookAt(0, target.y, 0);
    dummyObj.rotateY(Math.PI);
    const targetQuaternion = dummyObj.quaternion.clone();

    const randomRot = new THREE.Euler(Math.random(), Math.random(), Math.random());
    const startQuaternion = new THREE.Quaternion().setFromEuler(randomRot);

    photoItems.push({
        mesh: mesh,
        chaosPos: chaos,
        targetPos: target,
        startQuaternion: startQuaternion,
        targetQuaternion: targetQuaternion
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
                    photoItems[i].mesh.material.emissive = new THREE.Color(0x444444);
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
// 稍微调整 Bloom 参数，适应新的色彩
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
bloomPass.threshold = 0.8; // 稍微降低阈值，让绿色也能微发光
bloomPass.strength = 0.7;  // 稍微降低强度
bloomPass.radius = 0.5;
const composer = new EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);

// --- 8. AI 逻辑 (保持不变) ---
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

            const indexTip = landmarks[8], indexPip = landmarks[6];
            const middleTip = landmarks[12], middlePip = landmarks[10];
            const ringTip = landmarks[16], ringPip = landmarks[14];
            const isIndexUp = indexTip[1] < indexPip[1];
            const isMiddleUp = middleTip[1] < middlePip[1];
            const isRingDown = ringTip[1] > ringPip[1];

            if (isIndexUp && isMiddleUp && isRingDown) {
                if (state.viewMode !== 'gallery') {
                    state.viewMode = 'gallery';
                    state.galleryStartTime = Date.now();
                    state.targetProgress = 1;
                }
            } else if (openDist > 80) {
                state.targetProgress = 0;
                state.viewMode = 'tree';
                state.photoIndex = -1;
            } else {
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

// 【修改点 5：通用的粒子更新函数】
function updateParticleMesh(mesh, dataArray, progress, time) {
    for (let i = 0; i < dataArray.length; i++) {
        const d = dataArray[i];
        dummyObj.position.lerpVectors(d.chaosPos, d.targetPos, progress);

        if (progress < 0.5) {
            dummyObj.position.y += Math.sin(time + d.chaosPos.x) * 0.05;
        }
        dummyObj.rotation.x += d.rotSpeed.x;
        dummyObj.rotation.y += d.rotSpeed.y;

        // 使用各自的基础缩放比例
        const s = d.scaleBase * (0.5 + 0.5 * progress);
        dummyObj.scale.setScalar(s);
        dummyObj.updateMatrix();
        mesh.setMatrixAt(i, dummyObj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
}


function animate() {
    requestAnimationFrame(animate);
    const time = clock.getElapsedTime();
    state.progress += (state.targetProgress - state.progress) * 0.05;

    // 【修改点 6：分别更新金、绿两种粒子系统】
    updateParticleMesh(goldParticles, goldData, state.progress, time);
    updateParticleMesh(greenParticles, greenData, state.progress, time);


    // 红星
    starMesh.position.lerpVectors(starChaosPos, starTargetPos, state.progress);
    starMesh.rotation.y = time * 0.5;
    starMesh.scale.setScalar(0.5 + 0.5 * state.progress);

    // 装饰物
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

    // 照片动画
    let activeIndex = -1;
    if (state.viewMode === 'gallery') {
        const galleryDuration = 3000;
        const elapsed = Date.now() - state.galleryStartTime;
        activeIndex = Math.floor(elapsed / galleryDuration) % PHOTO_COUNT;
    }

    photoItems.forEach((item, i) => {
        let targetPos, targetQuat, targetScale;

        if (state.viewMode === 'gallery') {
            if (i === activeIndex) {
                targetPos = new THREE.Vector3(0, 2, 28);
                targetQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
                targetScale = 1.5; // 保持上次修改的小尺寸
            } else {
                targetPos = item.targetPos;
                targetQuat = item.targetQuaternion;
                targetScale = 1.0;
            }
        } else {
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

    // 相机移动
    const camX = state.handX * 30;
    const camY = 4 + state.handY * 20;
    const camZ = 35;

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

// 先启动渲染，再加载 AI
animate();
initAI();