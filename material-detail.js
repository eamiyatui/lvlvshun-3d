import * as THREE from 'three';
import {RoomEnvironment} from './vendor/RoomEnvironment.js';
import {physicalUVs} from './surface-rendering.js';

// Lazy, small material sample. It never changes the main camera, door dimensions,
// scene mode or configuration. Shared material/maps belong to the main preview.
export function createMaterialDetail(host,material){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(280,174,false);
  renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1;
  renderer.domElement.setAttribute('aria-label','当前型材材质的中性光近景');host.replaceChildren(renderer.domElement);
  const scene=new THREE.Scene();scene.background=new THREE.Color(0xe9ece8);scene.environmentIntensity=.65;
  const environment=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer),target=pmrem.fromScene(environment,.04);
  scene.environment=target.texture;environment.dispose();pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xf4f7ff,0x9a9b93,1.05));
  const light=new THREE.DirectionalLight(0xfffaf3,2.15);light.position.set(-.4,.8,1);scene.add(light);
  const rim=new THREE.DirectionalLight(0xffffff,.6);rim.position.set(.6,.2,-.3);scene.add(rim);
  const geometries=[];
  function bar(w,h,x,y){const g=physicalUVs(new THREE.BoxGeometry(w,h,.054),'wood');geometries.push(g);const mesh=new THREE.Mesh(g,material);mesh.position.set(x,y,0);scene.add(mesh);}
  bar(.047,.27,-.067,0);bar(.20,.047,.0565,.08);
  const camera=new THREE.PerspectiveCamera(33,280/174,.01,5);camera.position.set(.14,.1,.59);camera.lookAt(.015,.012,0);
  return {render(){renderer.render(scene,camera);},dispose(){geometries.forEach(g=>g.dispose());target.dispose();renderer.dispose();renderer.forceContextLoss();host.replaceChildren();}};
}
