import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// --- 全局状态 ---
const state = {
    progress: 0,       // 0 (Chaos) -> 1 (Tree)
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
camera.position.set(0, 2, 25);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.5;
container.appendChild(renderer.domElement);

// --- 2. 灯光系统 ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.2);
scene.add(ambientLight);

const spotLight = new THREE.SpotLight(0xD4AF37, 800);
spotLight.position.set(15, 25, 15);
spotLight.angle = 0.6;
spotLight.penumbra = 1;
spotLight.decay = 2;
spotLight.distance = 100;
scene.add(spotLight);

const pointLight = new THREE.PointLight(0x004225, 100, 20);
pointLight.position.set(0, -5, 5);
scene.add(pointLight);

// --- 3. 针叶粒子系统 (Shader) ---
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
            vec3 currentChaos = chaosPos;
            currentChaos.y += noise;
            vec3 pos = mix(currentChaos, targetPos, uProgress);
            if(uProgress > 0.8) {
                pos.x += sin(uTime * 2.0 + pos.y) * 0.05;
            }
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
            float glow = 1.0 - (r * 2.0);
            glow = pow(glow, 1.5);
            gl_FragColor = vec4(vColor, glow); 
        }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
});

const foliageSystem = new THREE.Points(foliageGeo, foliageMat);
scene.add(foliageSystem);

// --- 4. 装饰物系统 (InstancedMesh) ---
const ornamentMeshes = [];

function createOrnaments(count, geometry, material, scaleBase) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const dummy = new THREE.Object3D();
    const instanceData = [];

    for (let i = 0; i < count; i++) {
        const chaos = getSpherePoint(30);
        const target = getConePoint(-9, 9, 8.5); 
        
        instanceData.push({
            chaosPos: chaos,
            targetPos: target,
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
    color: 0x880000, roughness: 0.3, metalness: 0.4 
}), 0.8);

createOrnaments(60, new THREE.ConeGeometry(0.4, 0.8, 16), new THREE.MeshStandardMaterial({ 
    color: 0xD4AF37, roughness: 0.1, metalness: 1.0 
}), 0.5);

createOrnaments(80, new THREE.SphereGeometry(0.4, 16, 16), new THREE.MeshStandardMaterial({ 
    color: 0xeeeeee, roughness: 0.0, metalness: 0.8, emissive: 0x222222 
}), 0.6);


// --- 5. 照片系统 (修改：数量改为 12) ---
const PHOTO_COUNT = 12; // 刚好符合你的需求
const photoGroup = new THREE.Group();
const photoItems = []; 

function createPlaceholderTexture(index) {
    const cvs = document.createElement('canvas');
    cvs.width = 256; cvs.height = 320; 
    const ctx = cvs.getContext('2d');
    
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,256,320);
    ctx.fillStyle = '#111';
    ctx.fillRect(16, 16, 224, 224);
    ctx.fillStyle = '#666';
    ctx.font = '20px serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Photo ${index+1}`, 128, 280);
    
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

const photoGeo = new THREE.PlaneGeometry(1.5, 1.8); // 稍微调大一点，因为数量少了
for (let i = 0; i < PHOTO_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({ 
        map: createPlaceholderTexture(i),
        side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(photoGeo, mat);
    
    const chaos = getSpherePoint(25);
    // 稍微分散一点，因为只有12张，确保它们不重叠
    const target = getConePoint(-7, 8, 9.5); 

    photoItems.push({
        mesh: mesh,
        chaosPos: chaos,
        targetPos: target,
        randomRot: new THREE.Euler(Math.random(), Math.random(), Math.random())
    });
    
    photoGroup.add(mesh);
}
scene.add(photoGroup);

// --- 6. 用户上传逻辑 (关键修改：支持循环填充) ---
const fileInput = document.getElementById('photo-upload');
fileInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    // 我们要填满 PHOTO_COUNT (12) 个位置
    // 如果用户上传了 3 张，我们就循环用这 3 张去填
    for (let i = 0; i < PHOTO_COUNT; i++) {
        // 取模运算实现循环：files[0], files[1], files[2], files[0], files[1]...
        const file = files[i % files.length];
        
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                const cvs = document.createElement('canvas');
                cvs.width = 512; cvs.height = 640;
                const ctx = cvs.getContext('2d');
                
                ctx.fillStyle = '#fff';
                ctx.fillRect(0,0,512,640);
                
                const aspect = img.width / img.height;
                // 简单的 cover 模式裁剪
                let drawW = 448, drawH = 448;
                let sx = 0, sy = 0, sw = img.width, sh = img.height;

                if (aspect > 1) { // 宽图
                    sw = img.height; 
                    sx = (img.width - img.height) / 2;
                } else { // 长图
                    sh = img.width;
                    sy = (img.height - img.width) / 2;
                }

                ctx.drawImage(img, sx, sy, sw, sh, 32, 32, 448, 448);
                
                const tex = new THREE.CanvasTexture(cvs);
                tex.colorSpace = THREE.SRGBColorSpace;
                
                // 更新第 i 个 mesh 的贴图
                if (photoItems[i]) {
                    if (photoItems[i].mesh.material.map) {
                        photoItems[i].mesh.material.map.dispose(); 
                    }
                    photoItems[i].mesh.material.map = tex;
                    photoItems[i].mesh.material.needsUpdate = true;
                }
            };
        };
        reader.readAsDataURL(file);
    }
    
    alert(`Magic! ${files.length} photos are now floating in the tree.`);
});


// --- 7. 后期处理 (Bloom) ---
const renderScene = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
bloomPass.threshold = 0.15;
bloomPass.strength = 1.2;
bloomPass.radius = 0.8;

const composer = new EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);

// --- 8. AI 手势逻辑 ---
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
        statusText.innerText = "AI FAILED (Check Camera Permissions)";
        console.error(e);
        setInterval(() => {
            state.targetProgress = state.targetProgress === 0 ? 1 : 0;
        }, 4000);
    }
}

async function detect(model) {
    if (video.readyState === 4) {
        const predictions = await model.estimateHands(video);

        if (predictions.length > 0) {
            const hand = predictions[0];
            const landmarks = hand.landmarks;
            const palm = landmarks[9];
            const rawX = -1 * ((palm[0] / video.videoWidth) * 2 - 1);
            const rawY = -1 * ((palm[1] / video.videoHeight) * 2 - 1);
            
            state.handX += (rawX - state.handX) * 0.1;
            state.handY += (rawY - state.handY) * 0.1;

            const thumb = landmarks[4];
            const pinky = landmarks[20];
            const dist = Math.sqrt(
                Math.pow(thumb[0] - pinky[0], 2) + Math.pow(thumb[1] - pinky[1], 2)
            );
            state.targetProgress = dist > 60 ? 0 : 1;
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
    state.progress += (state.targetProgress - state.progress) * 0.05;

    foliageMat.uniforms.uTime.value = time;
    foliageMat.uniforms.uProgress.value = state.progress;

    ornamentMeshes.forEach(group => {
        const { mesh, data } = group;
        data.forEach((item, i) => {
            dummyObj.position.lerpVectors(item.chaosPos, item.targetPos, state.progress);
            if (state.progress < 0.5) {
                dummyObj.position.y += Math.sin(time + item.chaosPos.x) * 0.02;
            }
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
        if (state.progress > 0.8) {
            item.mesh.lookAt(0, item.mesh.position.y, 0);
        } else {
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

initAI();
animate();