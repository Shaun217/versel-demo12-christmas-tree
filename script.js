import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const state = {
    progress: 0,
    targetProgress: 0, 
    handX: 0,
    handY: 0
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

    const target = getConePoint(-12, 12, 10);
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
createOrnaments(40, new THREE.BoxGeometry(1.0, 1.0, 1.0), new THREE.MeshStandardMaterial({ 
    color: 0xaa0000, roughness: 0.3, metalness: 0.4 
}), 0.8);
createOrnaments(50, new THREE.SphereGeometry(0.6, 16, 16), new THREE.MeshStandardMaterial({ 
    color: 0xffffff, roughness: 0.1, metalness: 0.1, emissive: 0x333333 
}), 0.6);

// --- 5. 拍立得照片系统 ---
const PHOTO_COUNT = 12;
const photoGroup = new THREE.Group();
const photoItems = []; 

function createPolaroidTexture(image, indexLabel) {
    const cvs = document.createElement('canvas');
    cvs.width = 512; 
    cvs.height = 640; 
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

    // 树上坐标 (中下部，-9 到 -1)
    const targetY = Math.random() * 8 - 9; 
    const coneFactor = (12 - targetY) / 24; 
    const rAtHeight = 11 * coneFactor;
    const r = rAtHeight + 1.5; 

    // 角度限制：前半圆 (0 ~ PI)
    const angle = Math.random() * Math.PI;

    const target = new THREE.Vector3(
        r * Math.cos(angle),
        targetY,
        r * Math.sin(angle)
    );

    // 旋转计算：背对树干
    const randomRot = new THREE.Euler(Math.random()*0.5, Math.random()*Math.PI, 0);
    const startQuaternion = new THREE.Quaternion().setFromEuler(randomRot);

    const dummyObj = new THREE.Object3D();
    dummyObj.position.copy(target);
    dummyObj.lookAt(0, target.y, 0); 
    dummyObj.rotateY(Math.PI); // 背对树干
    const targetQuaternion = dummyObj.quaternion.clone();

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

// 上传监听 (恢复)
const fileInput = document.getElementById('photo-upload');
fileInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;
    const statusHint = document.getElementById('upload-hint');
    statusHint.innerText = "Processing...";
    
    // 循环填充逻辑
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

// --- 6. 后期处理 ---
const renderScene = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);

bloomPass.threshold = 0.9; 
bloomPass.strength = 0.6;
bloomPass.radius = 0.5;

const composer = new EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);

// --- 7. AI 逻辑 ---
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
        statusText.innerText = "AI FAILED (Check Permissions)";
        setInterval(() => { state.targetProgress = state.targetProgress === 0 ? 1 : 0; }, 4000);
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
            const pinky = landmarks[20];
            const dist = Math.sqrt(Math.pow(thumb[0] - pinky[0], 2) + Math.pow(thumb[1] - pinky[1], 2));
            state.targetProgress = dist > 60 ? 0 : 1;
        }
        requestAnimationFrame(() => detect(model));
    } else {
        requestAnimationFrame(() => detect(model));
    }
}

// --- 8. 动画 ---
const clock = new THREE.Clock();
const dummyObj = new THREE.Object3D();

function animate() {
    requestAnimationFrame(animate);
    const time = clock.getElapsedTime();
    state.progress += (state.targetProgress - state.progress) * 0.05;

    foliageMat.uniforms.uTime.value = time;
    foliageMat.uniforms.uProgress.value = state.progress;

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

    photoItems.forEach(item => {
        // 1. 位置插值
        item.mesh.position.lerpVectors(item.chaosPos, item.targetPos, state.progress);
        
        // 2. 旋转插值 (混沌 -> 贴合树干)
        item.mesh.quaternion.slerpQuaternions(item.startQuaternion, item.targetQuaternion, state.progress);

        const scale = 1.0 + state.progress * 0.2;
        item.mesh.scale.setScalar(scale);
    });

    const camX = state.handX * 12;
    const camY = 4 + state.handY * 6;
    camera.position.lerp(new THREE.Vector3(camX, camY, 35), 0.05);
    camera.lookAt(0, 2, 0);

    composer.render();
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});

initAI();
animate();