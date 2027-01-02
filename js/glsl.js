export const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; mat2 r=mat2(.8,.6,-.6,.8); for(int i=0;i<4;i++){ s+=a*vn(p); p=r*p*2.03+17.1; a*=.5; } return s/.94; }
float ridge(vec2 p){ float a=.5,s=0.; mat2 r=mat2(.8,.6,-.6,.8); for(int i=0;i<3;i++){ s+=a*(1.-abs(2.*vn(p)-1.)); p=r*p*2.1+9.7; a*=.5; } return s/.875; }
float band(float e,float x){ float w=max(fwidth(x)*1.2,.012); return smoothstep(e-w,e+w,x); }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
`;
export const QUAD_VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export const UV_VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

export const FIRE = `
vec4 fireRamp(float f, vec3 e, vec3 hot){
  float a=smoothstep(.10,.50,f), b=smoothstep(.34,.72,f), c=smoothstep(.62,.95,f);
  vec3 col=mix(e*.35, e*.95, b); col=mix(col, hot, c);
  return vec4(col, a*a*.78);
}`;

export const ORB_FS = /* glsl */`
varying vec2 vUv; uniform float uT,uHeat,uMode,uSeed; uniform vec3 uE,uHot;
${NOISE}
void main(){
  vec2 p=(vUv-.5)*2.; float d=length(p); if(d>1.) discard; float a=atan(p.y,p.x), t=uT+uSeed;
  float R=.34, red=step(.5,uMode)*step(uMode,1.5), pur=step(1.5,uMode), blu=1.-red-pur;
  float wob=(fbm(vec2(a*1.6+7.,t*2.2))-.5)*(.05+.10*red+.04*pur); float s=d/(R*(1.+wob));
  vec2 q=p/R; float z=sqrt(max(0.,1.-s*s));
  float col1=0., tw=t*(blu*2.6-red*2.2+pur*1.2); vec3 vol=vec3(0.);
  if(s<1.04) for(int i=0;i<4;i++){ float k=float(i)/3.; vec2 u=q*(1.+k*.9)/(1.+z*.55); float an=tw*(1.+k*.7)+(1.-z)*(blu*4.2-red*1.8+pur*3.)+k*1.7; mat2 m=mat2(cos(an),-sin(an),sin(an),cos(an)); u=m*u;
    vec2 w=vec2(fbm(u*1.7+t*.35+k*9.),fbm(u*1.7-t*.3+k*5.+3.)); float f=ridge(u*1.5+w*1.5+k*4.); float g=pow(clamp(f*1.08-.12,0.,1.),4.5); vol+=mix(uE,uHot,g)*g*(1.15-k*.55); }
  float inside=smoothstep(1.02,.90,s); float fres=pow(clamp(1.-z,0.,1.),2.4);
  vec3 c=vol*.85+uE*.13*(1.-pur*.6); c+=mix(uE,uHot,.35)*fres*(.75+.5*pur); 
  float ph=.5+.5*sin(a-t*2.6); c+=mix(vec3(.05,.28,1.),vec3(1.,.05,.12),ph)*pow(fres,1.2)*1.5*pur;
  float core=exp(-s*s*(blu*15.+red*11.+pur*8.)); c+=mix(uHot,vec3(1.),.5)*core*(1.25+.35*pur+.25*sin(t*41.)*red); c*=inside;
  float o=1.-inside, x=max(0.,s-1.), fall=smoothstep(1.,.36,d);
  float flow=t*(blu*1.1-red*1.9-pur*.35); float sp=a+(blu*1.5+pur*1.1)*log(d+.05)+t*(blu*1.6+pur*.9);
  float fil=s<.88?0.:pow(fbm(vec2(sp*3.2+uSeed*9.,d*2.2+flow*1.6)),3.2)*3.2+pow(fbm(vec2(sp*8.,d*3.6+flow*2.3)),5.)*6.;
  c+=uE*o*(exp(-x*3.6)*.40+exp(-x*1.3)*.13+fil*fall*fall*.6*uHeat); c+=uHot*o*fil*exp(-x*3.)*.55*uHeat;
  for(int i=0;i<2;i++){ float k=float(i); float an=t*(.9+k*.5)*(1.-2.*k)+k*1.3; mat2 r=mat2(cos(an*.35+k),-sin(an*.35+k),sin(an*.35+k),cos(an*.35+k)); vec2 e=r*p; e.y*=4.2; float l=length(e)-R*(1.55+k*.4); float ring=exp(-l*l*1900.)*smoothstep(.25,.6,fbm(vec2(atan(e.y,e.x)*1.5+t*3.,k*5.))); c+=mix(uE,mix(vec3(.12,.4,1.),vec3(1.,.1,.2),k),pur)*ring*1.3*uHeat*(blu*.5+pur)*(1.-inside*step(0.,e.y)); }
  float edge=smoothstep(1.,.80,d); gl_FragColor=vec4(c*edge,inside*edge*.92);
}`;

export const EYES = /* glsl */`uniform vec4 uEye[2]; uniform vec2 uLid[2]; uniform float uEyes,uA;
vec3 sixEyes(vec3 c,vec2 v){
  for(int i=0;i<2;i++){ vec4 e=uEye[i]; if(e.w<=0.) continue; vec2 d=(v-e.xy)*vec2(1.,1./uA)/e.z; float l=length(d), an=atan(d.y,d.x);
    float mid=(uLid[i].x+uLid[i].y)*.5, hf=max(.0001,(uLid[i].y-uLid[i].x)*.5); float lid=smoothstep(1.12,.8,abs(v.y-mid)/hf*(1.+.12*d.x*d.x));
    float iris=smoothstep(1.12,.92,l)*lid*uEyes*e.w; float pup=smoothstep(.3,.4,l);
    float fib=.65+.6*vn(vec2(an*9.,l*2.5+uT*.4)); float ring=smoothstep(.1,.0,abs(l-.62))*.8;
    vec3 ice=mix(vec3(.55,.95,1.),vec3(.03,.28,1.),smoothstep(.25,1.,l))*fib+ring*vec3(.6,.9,1.);
    c=mix(c,ice*(.12+.88*pup)*(.72+.55*smoothstep(1.,.3,l)),iris); c+=vec3(.9)*smoothstep(.2,.08,length(d-vec2(.3,-.35)))*iris;
    c+=vec3(.12,.5,1.)*(exp(-l*.8)*.30+exp(-abs(d.y)*2.2)*exp(-abs(d.x)*.28)*.4)*uEyes*e.w; }
  return c; }`;

export const LIVE_FS = `
varying vec2 vUv; uniform sampler2D tV,tM; uniform float uT,uHasM;
${NOISE}${EYES}
void main(){
  vec2 v=vec2(1.-vUv.x,1.-vUv.y);
  vec3 c=texture2D(tV,vec2(v.x,1.-v.y)).rgb;
  c=sixEyes(c,v);
  float m=1.; if(uHasM>.5){ vec2 u=vec2(v.x,v.y), px=vec2(1./256.,1./144.)*.75;
    m=texture2D(tM,u).r*.4; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.); m+=texture2D(tM,u+o*px).r*.15; } m=smoothstep(.42,.72,m); }
  gl_FragColor=vec4(c,m);
}`;
