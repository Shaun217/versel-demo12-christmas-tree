import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const state = {
    progress: 0,
    targetProgress: 0, 
    handX: 0,
    handY: 0,
    viewMode: 'tree',
    photoIndex: -1,
    isPinching: false,
    lastPinchTime: 0,
    aiEnabled: false, // 新增：标记 AI 是否可用
    autoMode: false   // 新增：是否处于自动演示模式
};

// --- 1. 场景初始化 ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020202);
scene.fog = new THREE.FogExp2(0x020202, 0.02);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 2, 30); 

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
container.appendChild(renderer.domElement);

// --- 2. 灯光 ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
scene.add(ambientLight);

const spotLight = new THREE.SpotLight(0xD4AF37, 600);
spotLight.position.set(20, 30, 20);
spotLight.angle = 0.5;
spotLight.penumbra = 0.5;
scene.add(spotLight);

// --- 3. 针叶粒子 ---
const PARTICLE_COUNT = 15000;
const foliageGeo = new THREE.BufferGeometry();
const chaosPositions = [];
const targetPositions = [];
const sizes = [];
const speeds = [];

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
    chaosPositions.push(chaos.x, chaos.y, chaos.z);

    const target = getConePoint(-12, 11, 10);
    targetPositions.push(target.x, target.y, target.z);

    sizes.push(Math.random());
    speeds.push(Math.random() * 0.5 + 0.5);
}

foliageGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(PARTICLE_COUNT * 3).fill(0), 3));
foliageGeo.setAttribute('chaosPos', new THREE.Float32BufferAttribute(chaosPositions, 3));
foliageGeo.setAttribute('targetPos', new THREE.Float32BufferAttribute(targetPositions, 3));
foliageGeo.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
foliageGeo.setAttribute('speed', new THREE.Float32BufferAttribute(speeds, 1));

const foliageMat = new THREE.ShaderMaterial({
    uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uColorHigh: { value: new THREE.Color(0xD4AF37) },
        uColorLow: { value: new THREE.Color(0x004225) }
    },
    vertexShader: `
        uniform float uTime;
        uniform float uProgress;
        attribute vec3 chaosPos;
        attribute vec3 targetPos;
        attribute float size;
        attribute float speed;
        varying vec3 vColor;
        uniform vec3 uColorHigh;
        uniform vec3 uColorLow;
        void main() {
            float noise = sin(uTime * speed + chaosPos.y) * 0.5;
            vec3 pos = mix(chaosPos, targetPos, uProgress);
            if(uProgress > 0.8) pos.x += sin(uTime * 2.0 + pos.y) * 0.05;
            else pos.y += noise;
            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            gl_PointSize = size * (400.0 / -mvPosition.z);
            float heightMix = (targetPos.y + 10.0) / 20.0;
            vColor = mix(uColorLow, uColorHigh, heightMix * uProgress + (1.0 - uProgress) * 0.5);
        }
    `,
    fragmentShader: `
        varying vec3 vColor;
        void main() {
            float r = distance(gl_PointCoord, vec2(0.5));
            if (r > 0.5) discard;
            gl_FragColor = vec4(vColor, 1.0);
        }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
});
scene.add(new THREE.Points(foliageGeo, foliageMat));

// --- 4. 树顶红星 ---
const starGeo = new THREE.OctahedronGeometry(1.2, 0); 
const starMat = new THREE.MeshStandardMaterial({
    color: 0xff0000,
    emissive: 0xff0000,
    emissiveIntensity: 3,
    roughness: 0.1,
    metalness: 0.8
});
const starMesh = new THREE.Mesh(starGeo, starMat);
const starTargetPos = new THREE.Vector3(0, 11.5, 0);
const starChaosPos = new THREE.Vector3(0, 30, 0);
scene.add(starMesh);

// --- 5. 装饰物 ---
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
createOrnaments(40, new THREE.BoxGeometry(1.0, 1.0, 1.0), new THREE.MeshStandardMaterial({ 
    color: 0xaa0000, roughness: 0.3, metalness: 0.4 
}), 0.8);
createOrnaments(50, new THREE.SphereGeometry(0.6, 16, 16), new THREE.MeshStandardMaterial({ 
    color: 0xffffff, roughness: 0.1, metalness: 0.1, emissive: 0x333333 
}), 0.6);

// --- 6. 拍立得照片 ---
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
    
    const chaos = getSpherePoint(30);
    const targetY = Math.random() * 8 - 9; 
    const coneFactor = (12 - targetY) / 24; 
    const r = 11 * coneFactor + 1.5; 
    const angle = Math.random() * Math.PI;
    const target = new THREE.Vector3(
        r * Math.cos(angle),
        targetY,
        r * Math.sin(angle)
    );

    const randomRot = new THREE.Euler(Math.random()*0.5, Math.random()*Math.PI, 0);
    const startQuaternion = new THREE.Quaternion().setFromEuler(randomRot);

    const dummyObj = new THREE.Object3D();
    dummyObj.position.copy(target);
    dummyObj.lookAt(0, target.y, 0); 
    dummyObj.rotateY(Math.PI); 
    const targetQuaternion = dummyObj.quaternion.clone();

    const galleryPos = new THREE.Vector3(0, 2, 24); 
    const galleryRot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));

    photoItems.push({
        mesh: mesh, 
        chaosPos: chaos, 
        targetPos: target,
        galleryPos: galleryPos,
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
bloomPass.threshold = 0.9; 
bloomPass.strength = 0.6;
bloomPass.radius = 0.5;
const composer = new EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);

// --- 8. AI 逻辑 (重构：防卡死 & 自动模式) ---
const video = document.getElementById('video');
const statusText = document.getElementById('status-text');

async function initAI() {
    try {
        // 设置 5 秒超时，如果 AI 加载太慢（如国内网络），自动切换到自动模式
        const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error("Timeout")), 5000)
        );
        
        statusText.innerText = "INITIALIZING AI...";
        
        // 尝试加载 AI
        await Promise.race([
            (async () => {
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
                    state.aiEnabled = true;
                    detect(model);
                };
            })(),
            timeoutPromise
        ]);

    } catch (e) {
        console.warn("AI Init failed or timed out:", e);
        // 进入自动演示模式
        state.aiEnabled = false;
        state.autoMode = true;
        statusText.innerText = "AUTO DEMO MODE (AI UNAVAILABLE)";
        statusText.style.color = "#ff8800";
        // 隐藏摄像头框
        document.querySelector('.ai-hud').style.display = 'none';
        startAutoAnimation();
    }
}

async function detect(model) {
    if (!state.aiEnabled) return;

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
            
            if (openDist > 80) {
                state.targetProgress = 0;
                state.viewMode = 'tree';
                state.photoIndex = -1;
            } else {
                state.targetProgress = 1;
            }

            const pinchDist = Math.sqrt(Math.pow(thumb[0] - index[0], 2) + Math.pow(thumb[1] - index[1], 2));
            const now = Date.now();
            if (pinchDist < 30) {
                if (!state.isPinching && (now - state.lastPinchTime > 500)) {
                    state.isPinching = true;
                    state.lastPinchTime = now;
                    if (state.viewMode === 'tree') {
                        state.viewMode = 'gallery';
                        state.photoIndex = 0;
                    } else {
                        state.photoIndex = (state.photoIndex + 1) % PHOTO_COUNT;
                    }
                }
            } else {
                state.isPinching = false;
            }
        }
        requestAnimationFrame(() => detect(model));
    } else {
        requestAnimationFrame(() => detect(model));
    }
}

// 自动动画逻辑 (当 AI 失败时)
function startAutoAnimation() {
    let autoTime = 0;
    setInterval(() => {
        autoTime += 1;
        // 每 8 秒切换一次 Chaos/Tree 状态
        state.targetProgress = Math.sin(autoTime * 0.4) > 0 ? 1 : 0;
        
        // 模拟手部移动
        state.handX = Math.sin(autoTime * 0.5) * 0.3;
        state.handY = Math.cos(autoTime * 0.3) * 0.2;
    }, 100);
}


// --- 9. 动画渲染循环 ---
const clock = new THREE.Clock();
const dummyObj = new THREE.Object3D();

function animate() {
    requestAnimationFrame(animate);
    const time = clock.getElapsedTime();
    
    // 状态插值
    state.progress += (state.targetProgress - state.progress) * 0.05;

    // Shader 更新
    foliageMat.uniforms.uTime.value = time;
    foliageMat.uniforms.uProgress.value = state.progress;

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

    // 照片更新
    photoItems.forEach((item, i) => {
        let targetPos, targetQuat, targetScale;
        if (state.viewMode === 'gallery' && i === state.photoIndex) {
            targetPos = item.galleryPos;
            targetQuat = item.galleryQuaternion;
            targetScale = 2.0;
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
        item.mesh.position.lerp(targetPos, 0.1);
        item.mesh.quaternion.slerp(targetQuat, 0.1);
        item.mesh.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);
    });

    // 相机移动
    const camX = state.handX * 12;
    const camY = 4 + state.handY * 6;
    const camZ = state.viewMode === 'gallery' ? 30 : 35;
    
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

// 先启动渲染循环，再加载 AI，避免黑屏
animate();
initAI();