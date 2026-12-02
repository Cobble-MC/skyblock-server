(function(root,f){if(typeof module==='object'&&module.exports)module.exports=f();else root.WG=f();})(this,function(){
var SP=100,OX=100,COLS=10,BUILD=40;
function origin(i){return{x:OX+(i%COLS)*SP,z:Math.floor(i/COLS)*SP};}
function cellIdx(x,z){var c=Math.round((x-OX)/SP),r=Math.round(z/SP);return(c<0||c>=COLS||r<0)?-1:r*COLS+c;}
function inZone(i,x,z){var o=origin(i);return Math.abs(x-o.x)<=BUILD&&Math.abs(z-o.z)<=BUILD;}
function hub(x,y,z){var r=x*x+z*z;if(r>144)return 0;if(y===64)return(Math.abs(x)<=1||Math.abs(z)<=1)?4:1;if(y===63||y===62)return 3;if(y===61&&r<=36)return 3;return 0;}
function isl(dx,dy,dz){var ax=Math.abs(dx),az=Math.abs(dz);
 if(dy===0&&ax<=3&&az<=3)return 1;
 if(dy===-1&&ax<=3&&az<=3)return 2;
 if(dy===-2&&ax<=2&&az<=2)return 2;
 if(dy===-3&&ax<=1&&az<=1)return 3;
 var lx=dx+2,lz=dz+2,alx=Math.abs(lx),alz=Math.abs(lz);
 if(lx===0&&lz===0&&dy>=1&&dy<=4)return 5;
 if(dy>=3&&dy<=4&&alx<=2&&alz<=2&&!(alx===2&&alz===2))return 6;
 if(dy===5&&alx<=1&&alz<=1&&!(alx===1&&alz===1))return 6;
 return 0;}
function base(x,y,z,has){if(y<20||y>120)return 0;var h=hub(x,y,z);if(h)return h;var i=cellIdx(x,z);if(i<0||!has(i))return 0;var o=origin(i);return isl(x-o.x,y-64,z-o.z);}
return{SP:SP,BUILD:BUILD,origin:origin,cellIdx:cellIdx,inZone:inZone,base:base,HUB:{x:0.5,y:65,z:0.5},spawn:function(i){var o=origin(i);return{x:o.x+0.5,y:65,z:o.z+0.5};}};});
