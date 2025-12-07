import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// --- 全局状态 ---
const state = {
    progress: 0,       // 0 (Chaos) -> 1 (Tree)
    targetProgress: 0, // AI 控制的目标值
    handX: 0,          // 手的位置 X (-1 到 1)
    handY: 0           // 手的位置 Y (-1 到 1)
};

// --- 1. 场景初始化 ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050505);
scene.fog = new THREE.FogExp2(0x050505, 0.02);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 2, 25);

const renderer = new THREE.WebGLRenderer({ antialias: false }); // Post-processing 不需要原生抗锯齿
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
container.appendChild(renderer.domElement);

// --- 2. 灯光系统 ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

const spotLight = new THREE.SpotLight(0xD4AF37, 500); // 金色聚光灯
spotLight.position.set(10, 20, 10);
spotLight.angle = 0.5;
spotLight.penumbra = 1;
scene.add(spotLight);

// --- 3. 核心：针叶粒子系统 (Shader) ---
const PARTICLE_COUNT = 15000;
const geometry = new THREE.BufferGeometry();

const positions = [];      // 只是为了占位，Shader 中不直接用
const chaosPositions = []; // 乱序位置
const targetPositions = [];// 树形位置
const sizes = [];
const speeds = [];

for (let i = 0; i < PARTICLE_COUNT; i++) {
    positions.push(0, 0, 0);

    // Chaos: 球形分布
    const r = 35 * Math.cbrt(Math.random());
    const theta = Math.random() * 2 * Math.PI;
    const phi = Math.acos(2 * Math.random() - 1);
    chaosPositions.push(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.sin(phi) * Math.sin(theta),
        r * Math.cos(phi)
    );

    // Target: 圆锥形分布
    const y = Math.random() * 20 - 10; // 高度 -10 到 10
    const coneR = (10 - y) * 0.4;
    const angle = Math.random() * 2 * Math.PI;
    const rad = Math.random() * coneR;
    targetPositions.push(
        rad * Math.cos(angle),
        y,
        rad * Math.sin(angle)
    );

    sizes.push(Math.random());
    speeds.push(Math.random());
}

geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
geometry.setAttribute('chaosPos', new THREE.Float32BufferAttribute(chaosPositions, 3));
geometry.setAttribute('targetPos', new THREE.Float32BufferAttribute(targetPositions, 3));
geometry.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
geometry.setAttribute('speed', new THREE.Float32BufferAttribute(speeds, 1));

const material = new THREE.ShaderMaterial({
    uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uColorHigh: { value: new THREE.Color(0xD4AF37) }, // 金色
        uColorLow: { value: new THREE.Color(0x004225) }   // 祖母绿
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
            float noise = sin(uTime * speed + chaosPos.y) * 0.3;
            // 核心插值
            vec3 pos = mix(chaosPos, targetPos, uProgress);
            pos.y += noise * (1.0 - uProgress); // 混沌时漂浮

            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            
            gl_PointSize = size * (300.0 / -mvPosition.z);

            // 颜色混合
            float heightMix = (targetPos.y + 10.0) / 20.0;
            vColor = mix(uColorLow, uColorHigh, heightMix * uProgress + (1.0 - uProgress) * 0.5);
        }
    `,
    fragmentShader: `
        varying vec3 vColor;
        void main() {
            float r = distance(gl_PointCoord, vec2(0.5));
            if (r > 0.5) discard;
            float glow = 1.0 - (r * 2.0);
            glow = pow(glow, 1.5);
            gl_FragColor = vec4(vColor, glow); // 不透明度随辉光变化
        }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
});

const points = new THREE.Points(geometry, material);
scene.add(points);

// --- 4. 装饰物：拍立得照片 (InstancedMesh) ---
// 简化为一个发光的白色方块代表照片
const PHOTO_COUNT = 80;
const photoGeo = new THREE.PlaneGeometry(0.8, 1.0);
const photoMat = new THREE.MeshBasicMaterial({ 
    color: 0xffffff, 
    side: THREE.DoubleSide
});
const photos = new THREE.InstancedMesh(photoGeo, photoMat, PHOTO_COUNT);
scene.add(photos);

// 预计算照片的两种位置
const photoData = [];
const dummy = new THREE.Object3D();

for (let i = 0; i < PHOTO_COUNT; i++) {
    // 树上位置
    const y = Math.random() * 18 - 9;
    const r = (10 - y) * 0.45; // 在树表面
    const angle = Math.random() * Math.PI * 2;
    const targetPos = new THREE.Vector3(r * Math.cos(angle), y, r * Math.sin(angle));
    
    // 随机位置
    const chaosPos = new THREE.Vector3(
        (Math.random() - 0.5) * 30,
        (Math.random() - 0.5) * 30,
        (Math.random() - 0.5) * 30
    );
    
    photoData.push({ targetPos, chaosPos, randomRot: new THREE.Euler(Math.random(), Math.random(), Math.random()) });
}

// --- 5. 后期处理 (Bloom) ---
const renderScene = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
bloomPass.threshold = 0.2;
bloomPass.strength = 1.5; // 辉光强度
bloomPass.radius = 0.5;

const composer = new EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);

// --- 6. AI 手势逻辑 ---
const video = document.getElementById('video');
const statusText = document.getElementById('status-text');

async function initAI() {
    try {
        await tf.ready();
        const model = await handpose.load();
        statusText.innerText = "CAMERA ACCESS REQUIRED...";
        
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
        statusText.innerText = "AI FAILED: " + e.message;
        console.error(e);
        // 降级：自动播放动画
        setInterval(() => {
            state.targetProgress = state.targetProgress === 0 ? 1 : 0;
        }, 3000);
    }
}

async function detect(model) {
    if (video.readyState === 4) {
        const predictions = await model.estimateHands(video);

        if (predictions.length > 0) {
            const hand = predictions[0];
            const landmarks = hand.landmarks;

            // 控制视角 (基于手掌中心)
            const palm = landmarks[9];
            // 归一化到 -1 ~ 1, 并简单平滑
            const rawX = -1 * ((palm[0] / video.videoWidth) * 2 - 1);
            const rawY = -1 * ((palm[1] / video.videoHeight) * 2 - 1);
            
            // 简单的惯性平滑
            state.handX += (rawX - state.handX) * 0.1;
            state.handY += (rawY - state.handY) * 0.1;

            // 控制形态 (基于拇指和小指距离)
            const thumb = landmarks[4];
            const pinky = landmarks[20];
            const dist = Math.sqrt(
                Math.pow(thumb[0] - pinky[0], 2) + Math.pow(thumb[1] - pinky[1], 2)
            );
            
            // 距离大(张开) -> Chaos(0), 距离小(握拳) -> Tree(1)
            state.targetProgress = dist > 60 ? 0 : 1;
        }
        requestAnimationFrame(() => detect(model));
    } else {
        requestAnimationFrame(() => detect(model));
    }
}

// --- 7. 渲染循环 ---
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    const delta = clock.getDelta();
    const time = clock.getElapsedTime();

    // 1. 状态插值 (Lerp)
    state.progress += (state.targetProgress - state.progress) * 0.05;

    // 2. 更新 Shader Uniforms
    material.uniforms.uTime.value = time;
    material.uniforms.uProgress.value = state.progress;

    // 3. 更新 InstancedMesh (照片)
    for (let i = 0; i < PHOTO_COUNT; i++) {
        const d = photoData[i];
        
        // 位置插值
        dummy.position.lerpVectors(d.chaosPos, d.targetPos, state.progress);
        
        // 旋转：树形态时整齐，混沌时乱转
        dummy.rotation.copy(d.randomRot);
        if (state.progress > 0.8) {
            // 让照片在树上时正面朝外 (简单模拟)
            dummy.lookAt(0, dummy.position.y, 0);
        }
        
        // 缩放：混沌时小一点
        const scale = 0.5 + 0.5 * state.progress;
        dummy.scale.set(scale, scale, scale);
        
        dummy.updateMatrix();
        photos.setMatrixAt(i, dummy.matrix);
    }
    photos.instanceMatrix.needsUpdate = true;

    // 4. 更新相机视角 (基于手势)
    const camX = state.handX * 10;
    const camY = 2 + state.handY * 5;
    camera.position.lerp(new THREE.Vector3(camX, camY, 25), 0.05);
    camera.lookAt(0, 0, 0);

    // 5. 渲染
    composer.render();
}

// 窗口大小调整
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});

// 启动
initAI();
animate();