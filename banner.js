import * as T from 'three';
export function createHolidayBanner(font){
 const group=new T.Group();group.name='Wheels Up holiday banner';
 const navy=new T.MeshStandardMaterial({color:0x09264c,roughness:.45,metalness:.3});
 const gold=new T.MeshStandardMaterial({color:0xe4c186,roughness:.3,metalness:.65});
 const white=new T.MeshStandardMaterial({color:0xfff7e5,roughness:.35,emissive:0x67512d,emissiveIntensity:.22});
 function box(w,h,d,material,x,y,z){const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;group.add(m);return m;}
 box(11.4,2.9,.18,gold,0,5.7,0);box(11.12,2.62,.22,navy,0,5.7,.04);
 for(const x of [-5.3,5.3]){box(.1,4.4,.1,gold,x,2.2,0);box(.65,.1,.7,navy,x,.05,0);}
 function lettering(text,size,y,material){const geometry=new T.ExtrudeGeometry(font.generateShapes(text,size),{depth:.075,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:2,curveSegments:8});geometry.computeBoundingBox();const bounds=geometry.boundingBox;geometry.translate(-(bounds.min.x+bounds.max.x)/2,0,0);const m=new T.Mesh(geometry,material);m.position.set(0,y,.19);m.castShadow=true;group.add(m);return m;}
 lettering('WHEELS UP',.84,5.85,white);lettering('HAPPY HOLIDAYS',.47,4.78,gold);
 for(let i=0;i<25;i++){const material=new T.MeshStandardMaterial({color:0xffe1a2,emissive:0xffc86b,emissiveIntensity:1.8});const light=new T.Mesh(new T.SphereGeometry(.043,8,6),material);light.position.set(-5.3+i*10.6/24,7.02,.15);light.userData.holidayBulb=true;group.add(light);}
 group.position.set(0,0,-7);return group;
}
