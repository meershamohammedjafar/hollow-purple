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
  float a=band(.18,f), b=band(.42,f), c=band(.68,f);
  vec3 col=mix(e*.5, e*1.05, b); col=mix(col, hot*1.15, c);
  return vec4(col, a*.92);
}`;

export const ORB_FS = `
varying vec2 vUv; uniform float uT,uHeat,uMode,uSeed; uniform vec3 uE,uHot;
${NOISE}
void main(){
  vec2 p=(vUv-.5)*2.; float d=length(p), a=atan(p.y,p.x), t=uT+uSeed;
  float R=.34, red=step(.5,uMode)*step(uMode,1.5), pur=step(1.5,uMode), blu=1.-red-pur;
  float spike=red*pow(vn(vec2(a*4.,floor(t*14.)*3.1)),3.)*.16+pur*(vn(vec2(a*3.,t*5.))-.5)*.05;
  float s=d/(R+spike);
  vec2 q=p/R; float z=sqrt(max(0.,1.-dot(q,q)));
  float tw=t*(blu*3.2-red*2.+pur*1.4)+(1.-z)*(blu*3.5-red*1.5+pur*2.4); mat2 m=mat2(cos(tw),-sin(tw),sin(tw),cos(tw));
  float sw=ridge(m*q*1.6+uSeed);
  float body=band(0.,1.-s);
  vec3 col=mix(uE*.28,uE*.95,band(.5,sw)); col=mix(col,uHot*1.15,band(.74,sw+z*.14));
  float core=mix(smoothstep(.42,.08,s),smoothstep(.55,.2,s),pur); col=mix(col,vec3(1.)*1.9,core);
  float rim=smoothstep(.62,.98,s)*body; float ph=.5+.5*sin(a*2.-t*5.);
  col=mix(col,mix(vec3(.12,.4,1.),vec3(1.,.12,.2),ph)*1.8,rim*pur*.8); col*=body;
  float out1=1.-body, fall=smoothstep(1.,.34,d);
  float flow=t*(blu*1.5-red*2.6-pur*.5);
  float rays=pow(vn(vec2(a*7.+uSeed*9.,d*3.2+flow*2.)),2.4)*pow(vn(vec2(a*17.,d*1.4+flow)),1.2)*3.;
  float arms=pur*0.+blu*smoothstep(.62,.95,.5+.5*sin(a*3.+log(d+.02)*7.+t*6.))*.7;
  float halo=exp(-max(0.,s-1.)*2.8);
  col+=uE*out1*(halo*.62+(rays+arms)*fall*.85*uHeat);
  for(int i=0;i<2;i++){ float k=float(i); float an=t*(1.3+k*.8)*(1.-2.*k)+k*1.4; mat2 r=mat2(cos(an),-sin(an),sin(an),cos(an)); vec2 o=r*p; o.y*=3.6;
    float rr=abs(length(o)-R*(1.6+k*.45)); float ring=smoothstep(.035,0.,rr)*smoothstep(.2,.5,vn(vec2(atan(o.y,o.x)*2.+t*4.,k*5.)));
    vec3 rc=mix(uHot*1.4,mix(vec3(.2,.5,1.),vec3(1.,.2,.28),k)*1.7,pur); col+=rc*ring*uHeat*(blu*.6+pur)*(1.-body*step(0.,o.y)); }
  float edge=smoothstep(1.,.82,d);
  gl_FragColor=vec4(col*edge,body*edge);
}`;

export const AURA_FS = `
varying vec2 vUv; uniform sampler2D tMap; uniform float uT,uP,uPad; uniform vec3 uE,uHot; uniform vec2 uAsp;
${NOISE}${FIRE}
float A(vec2 u){ u=(u-.5)*(1.+2.*uPad)+.5; u.y+=uPad*.55; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) return 0.; return texture2D(tMap,u).a; }
void main(){
  float f=0.; vec2 q=vUv*uAsp;
  for(int i=0;i<11;i++){ float k=float(i)/10.;
    float n=fbm(q*vec2(7.,3.6)-vec2(0.,uT*(3.1+k))+float(i)*.13);
    vec2 o=vec2((n-.5)*.17*k, -k*.27*uP*(.45+n));
    f=max(f, A(vUv+o)*(1.-k*.86)*(.55+n*.75)); }
  f*=smoothstep(.0,.25,uP);
  vec4 c=fireRamp(f,uE,uHot);
  float edge=smoothstep(0.,.05,vUv.x)*smoothstep(1.,.95,vUv.x)*smoothstep(1.,.93,vUv.y);
  gl_FragColor=vec4(c.rgb,c.a*edge*.95);
}`;

export const LIVE_FS = `
varying vec2 vUv; uniform sampler2D tV,tM; uniform float uT,uEyes,uHasM,uA; uniform vec4 uEye[2]; uniform vec2 uLid[2];
${NOISE}
void main(){
  vec2 v=vec2(1.-vUv.x,1.-vUv.y);
  vec3 c=texture2D(tV,vec2(v.x,1.-v.y)).rgb;
  for(int i=0;i<2;i++){ vec4 e=uEye[i]; if(e.w<=0.) continue; vec2 d=(v-e.xy)*vec2(1.,1./uA)/e.z; float l=length(d), an=atan(d.y,d.x);
    float mid=(uLid[i].x+uLid[i].y)*.5, hf=max(.0001,(uLid[i].y-uLid[i].x)*.5); float lid=smoothstep(1.12,.8,abs(v.y-mid)/hf*(1.+.12*d.x*d.x));
    float iris=smoothstep(1.12,.92,l)*lid*uEyes*e.w; float pup=smoothstep(.3,.4,l);
    float fib=.65+.6*vn(vec2(an*9.,l*2.5+uT*.4)); float ring=smoothstep(.1,.0,abs(l-.62))*.8;
    vec3 ice=mix(vec3(.55,.95,1.),vec3(.03,.28,1.),smoothstep(.25,1.,l))*fib+ring*vec3(.6,.9,1.);
    c=mix(c,ice*(.25+.75*pup)*1.7,iris); c+=vec3(1.)*smoothstep(.2,.08,length(d-vec2(.3,-.35)))*iris;
    c+=vec3(.12,.5,1.)*(exp(-l*.8)*.6+exp(-abs(d.y)*2.2)*exp(-abs(d.x)*.28)*.4)*uEyes*e.w; }
  float m=1.; if(uHasM>.5){ vec2 u=vec2(v.x,v.y), px=vec2(1./256.,1./144.)*.75;
    m=texture2D(tM,u).r*.4; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.); m+=texture2D(tM,u+o*px).r*.15; } m=smoothstep(.42,.72,m); }
  gl_FragColor=vec4(c,m);
}`;
