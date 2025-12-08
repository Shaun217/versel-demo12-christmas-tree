import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// ==========================================
// 🛠️ 配置区域
// ==========================================
const IMAGE_FILES = [
    '1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'
    // 放入你的 assets 图片文件名
];
// ==========================================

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
camera.position.set(0, 2, 28); // 相机稍微拉远一点点，因为照片变大了

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1; 
container.appendChild(renderer.domElement);

// --- 2. 灯光 (增强亮度) ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.7); // 调高环境光，减少死黑
scene.add(ambientLight);

const spotLight = new THREE.SpotLight(0xD4AF37, 800);
spotLight.position.set(15, 25, 15);
spotLight.angle = 0.6;
spotLight.penumbra = 1;
spotLight.decay = 2;
spotLight.distance = 100;
scene.add(spotLight);

const pointLight = new THREE.PointLight(0x004225, 150, 20);
pointLight.position.set(0, -5, 5);
scene.add(pointLight);

// --- 3. 针叶粒子系统 ---
const PARTICLE_COUNT = 18000;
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
    const chaos = getSpherePoint(35);
    chaosPositions.push(chaos.x, chaos.y, chaos.z);

    const target = getConePoint(-10, 10, 8);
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
            gl_PointSize = size * (350.0 / -mvPosition.z);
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
        const chaos = getSpherePoint(30);
        const target = getConePoint(-9, 9, 8.5);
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

createOrnaments(50, new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshStandardMaterial({ 
    color: 0x880000, roughness: 0.4, metalness: 0.3 
}), 0.8);
createOrnaments(60, new THREE.ConeGeometry(0.4, 0.8, 16), new THREE.MeshStandardMaterial({ 
    color: 0xD4AF37, roughness: 0.2, metalness: 0.8 
}), 0.5);
createOrnaments(80, new THREE.SphereGeometry(0.4, 16, 16), new THREE.MeshStandardMaterial({ 
    color: 0xffffff, roughness: 0.1, metalness: 0.1, emissive: 0x222222 
}), 0.6);

// --- 5. 照片系统 (高清、高亮、大尺寸) ---
const PHOTO_COUNT = 12;
const photoGroup = new THREE.Group();
const photoItems = []; 

// 辅助：生成高清拍立得纹理 (分辨率翻倍：1024x1280)
function createPolaroidTexture(image) {
    const cvs = document.createElement('canvas');
    // 分辨率翻倍，保证大尺寸下依然清晰
    cvs.width = 1024; cvs.height = 1280; 
    const ctx = cvs.getContext('2d');
    
    // 米白色背景，带一点点纹理感
    ctx.fillStyle = '#fdfdfd'; 
    ctx.fillRect(0,0,1024,1280);
    
    // 绘制图片 (Cover 模式居中裁剪)
    const aspect = image.width / image.height;
    let sx = 0, sy = 0, sw = image.width, sh = image.height;
    // 目标绘制区 (留出边框: 64px padding)
    const tx = 64, ty = 64, tw = 896, th = 896; 
    const targetAspect = tw / th;

    if (aspect > targetAspect) {
        sw = image.height * targetAspect;
        sx = (image.width - sw) / 2;
    } else {
        sh = image.width / targetAspect;
        sy = (image.height - sh) / 2;
    }

    ctx.drawImage(image, sx, sy, sw, sh, tx, ty, tw, th);
    
    // 底部文字
    ctx.fillStyle = '#1a1a1a';
    ctx.font = 'bold 50px serif';
    ctx.textAlign = 'center';
    ctx.fillText('Grand Memory', 512, 1160); // 文字位置下移

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    // 开启各向异性过滤，侧面看也很清晰
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
}

// 默认占位图 (高清版)
function createPlaceholderTexture(index) {
    const cvs = document.createElement('canvas');
    cvs.width = 512; cvs.height = 640;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#eaeaea';
    ctx.fillRect(0,0,512,640);
    ctx.fillStyle = '#666';
    ctx.font = '30px serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Loading Photo ${index+1}...`, 256, 320);
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

// ⚠️ 尺寸翻倍：从 1.5x1.8 改为 3.0x3.6
const photoGeo = new THREE.PlaneGeometry(3.0, 3.6);

for (let i = 0; i < PHOTO_COUNT; i++) {
    // ⚠️ 材质升级：增加自发光 (Emissive)，防止变暗
    const mat = new THREE.MeshStandardMaterial({ 
        map: createPlaceholderTexture(i),
        side: THREE.DoubleSide,
        roughness: 0.6, // 稍微光滑一点点，提升质感
        metalness: 0.1,
        emissive: 0x222222, // 关键：自发光，保证在暗处也能看清
        emissiveIntensity: 0.5 
    });
    const mesh = new THREE.Mesh(photoGeo, mat);
    
    const chaos = getSpherePoint(25);
    // 调整目标位置：因为照片大了，稍微往外扩一点 (半径 9.5 -> 10.5)
    const target = getConePoint(-7, 8, 10.5); 

    photoItems.push({
        mesh: mesh, chaosPos: chaos, targetPos: target,
        randomRot: new THREE.Euler(Math.random(), Math.random(), Math.random())
    });
    photoGroup.add(mesh);
}
scene.add(photoGroup);

// 自动加载图片逻辑
function loadLocalPhotos() {
    if (IMAGE_FILES.length === 0) return;
    const loader = new THREE.ImageLoader();
    const statusDiv = document.getElementById('loading-status');

    for (let i = 0; i < PHOTO_COUNT; i++) {
        const fileName = IMAGE_FILES[i % IMAGE_FILES.length];
        const url = `./assets/${fileName}`;

        loader.load(
            url,
            (image) => {
                const tex = createPolaroidTexture(image);
                if (photoItems[i]) {
                    photoItems[i].mesh.material.map.dispose();
                    photoItems[i].mesh.material.map = tex;
                    // 加载成功后，稍微提高一点自发光亮度，让照片更亮眼
                    photoItems[i].mesh.material.emissive = new THREE.Color(0x333333);
                    photoItems[i].mesh.material.needsUpdate = true;
                }
            },
            undefined,
            (err) => {
                console.warn(`Failed to load ${fileName}`);
            }
        );
    }
    if (statusDiv) {
        statusDiv.innerText = "MEMORIES LOADED";
        setTimeout(() => { statusDiv.style.opacity = 0; }, 3000);
    }
}

// --- 6. 后期处理 ---
const renderScene = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);

bloomPass.threshold = 0.85; 
bloomPass.strength = 0.7;   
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
        statusText.innerText = "AI FAILED";
        console.error(e);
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
        item.mesh.position.lerpVectors(item.chaosPos, item.targetPos, state.progress);
        if (state.progress > 0.8) item.mesh.lookAt(0, item.mesh.position.y, 0);
        else {
            item.mesh.rotation.x = item.randomRot.x + time * 0.1;
            item.mesh.rotation.y = item.randomRot.y + time * 0.1;
        }
        const scale = 1.0 + state.progress * 0.2;
        item.mesh.scale.setScalar(scale);
    });

    const camX = state.handX * 12;
    const camY = 4 + state.handY * 6;
    camera.position.lerp(new THREE.Vector3(camX, camY, 25), 0.05);
    camera.lookAt(0, 2, 0);

    composer.render();
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});

loadLocalPhotos();
initAI();
animate();