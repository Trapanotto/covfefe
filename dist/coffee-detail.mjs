// Seeded surfaces keep the same roast and foam pattern when a shot is paused.
function generator(seed) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  };
}
function surface(THREE, size, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createCrema(THREE) {
  const random = generator(72814);
  const noise = Float32Array.from({length: 128 * 128}, random);
  function value(x, y) {
    const i = Math.floor(x), j = Math.floor(y);
    const ease = t => t*t*(3-2*t);
    const u=ease(x-i), v=ease(y-j);
    const at = (a,b) => noise[(a&127)+128*(b&127)];
    return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v;
  }
  return surface(THREE, 512, (c, n) => {
    const pixels=c.createImageData(n,n);
    for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
      const sx=x/n*7, sy=y/n*7;
      const warp=value(sx*.68,sy*.68)*4;
      const field=value(sx+warp,sy+2*value(sx*.7+4,sy*.7));
      const mottling=.27*value(sx*4,sy*4)+.12*value(sx*13,sy*13);
      const pigment=Math.min(1,Math.max(0,(field-.20)*1.1+mottling-.12));
      const i=(x+y*n)*4;
      pixels.data.set([93+144*pigment,41+139*pigment,14+82*pigment,255],i);
    }
    c.putImageData(pixels,0,0);
    for(let i=0;i<2800;i++){
      const x=random()*n,y=random()*n,r=.3+2.1*random()**3;
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle='rgba(69,32,10,.30)';c.fill();
      c.beginPath();c.arc(x,y,r,.8,3.6);c.strokeStyle='rgba(255,217,156,.58)';c.lineWidth=.55;c.stroke();
    }
  });
}

export function createBeans(THREE, parent) {
  const random=generator(4217);
  const geometry=new THREE.SphereGeometry(1,32,22);
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    // Pinch a winding cleft into both lobes on the flat face of the seed.
    const seam=x-.075*Math.sin(z*3.7);
    const cleft=Math.exp(-seam*seam*78)*Math.max(0,y)*.60;
    const skin=1+.023*Math.sin(x*11+z*6)*Math.cos(y*9);
    p.setXYZ(i,(x+.055*z*z)*.063*skin,(y-cleft)*.050*skin,z*.104*skin);
  }
  geometry.computeVertexNormals();
  const skin=surface(THREE,128,(c,n)=>{
    c.fillStyle='#e0d1bc';c.fillRect(0,0,n,n);
    for(let i=0;i<4000;i++){c.fillStyle=random()>.4?'#b19e84':'#fff2da';c.globalAlpha=.23;c.fillRect(random()*n,random()*n,.6+random()*2,.8);}
  });
  const material=new THREE.MeshStandardMaterial({color:0xffffff,map:skin,roughness:.46,metalness:.03});
  const poses=[];
  for(let layer=0;layer<6;layer++){
    const radius=.355+layer*.016;
    const count=Math.round(Math.PI*radius*radius/.022);
    for(let j=0;j<count;j++){
      const a=j*2.399963+layer*1.8,r=radius*Math.sqrt((j+.4)/count);
      const pose=new THREE.Object3D();
      pose.position.set(-.55+Math.cos(a)*r,4.315+layer*.070+.016*random(),-.16+Math.sin(a)*r);
      pose.rotation.set((random()-.5)*1.25,random()*Math.PI*2,(random()-.5)*1.3);
      pose.scale.setScalar(.91+.15*random());pose.updateMatrix();poses.push(pose.matrix.clone());
    }
  }
  const beans=new THREE.InstancedMesh(geometry,material,poses.length);
  const color=new THREE.Color();
  for(let i=0;i<poses.length;i++){
    beans.setMatrixAt(i,poses[i]);color.setRGB(.095+.065*random(),.031+.017*random(),.009+.008*random());beans.setColorAt(i,color);
  }
  beans.castShadow=beans.receiveShadow=true;parent.add(beans);
  return {mesh:beans,update(grams){beans.count=Math.round(poses.length*Math.max(0,Math.min(1,grams/180)));}};
}

export function createPuckMaterial(THREE) {
  const random=generator(97013);
  const grounds=surface(THREE,256,(c,n)=>{
    c.fillStyle='#693c27';c.fillRect(0,0,n,n);
    for(let i=0;i<17000;i++){
      const light=random();
      c.fillStyle=light>.80?'#9d6542':light>.48?'#81492c':light>.22?'#4d2c1f':'#33231a';
      c.fillRect(random()*n,random()*n,.4+2.2*random(),.6+1.7*random());
    }
  });
  grounds.wrapS=grounds.wrapT=THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({map:grounds,bumpMap:grounds,bumpScale:.004,
    color:0xffffff,roughness:.9});
}
