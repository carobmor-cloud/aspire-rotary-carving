import re
sim=open('app/Simulator_v12.htm').read()
core=open('app/core.js').read()
fs=sim[sim.index('const FS = () =>'):sim.index('function setup()')]
# shader: any number of sides up to 12, plus a ghost of the stock while setting up
fs=fs.replace('const FS = () => `','const FS = `').replace('uniform vec2 rot[${layers.length}];','uniform vec2 rot[12]; uniform int nl,ghost;').replace('k<${layers.length};k++){','k<12;k++){ if(k>=nl)break;')
g='''  if(ghost==1){ // where the ray first meets the raw stock
    float c=cos(th),s=sin(th); vec3 r=vec3(ro.x,ro.y*c+ro.z*s,-ro.y*s+ro.z*c),d=vec3(F.x,F.y*c+F.z*s,-F.y*s+F.z*c); float n=-1e9,f=1e9;
    if(abs(d.x)>1e-6){float a=-r.x/d.x,b=(len-r.x)/d.x;n=max(n,min(a,b));f=min(f,max(a,b));} else if(r.x<0.||r.x>len)f=-2e9;
    if(sq==1){ for(int k=1;k<3;k++){ if(abs(d[k])>1e-6){float a=(-size*.5-r[k])/d[k],b=(size*.5-r[k])/d[k];n=max(n,min(a,b));f=min(f,max(a,b));} else if(abs(r[k])>size*.5)f=-2e9; } }
    else { float A=dot(d.yz,d.yz),B=dot(r.yz,d.yz),D=B*B-A*(dot(r.yz,r.yz)-size*size*.25); if(D<0.)f=-2e9; else if(A>1e-6){n=max(n,(-B-sqrt(D))/A);f=min(f,(-B+sqrt(D))/A);} }
    if(f>n) col=mix(col,vec3(.45,.58,.72),.20+.20*exp(-(f-n)/(sw*.35))); }
'''
fs=fs.replace('  o=vec4(col,1); }`;',g+'  o=vec4(col,1); }`;'); fs=fs.replace('uniform int nl,ghost;','uniform int nl,ghost; uniform float fine;')
fs=fs.replace('dt=max(max(cell,sw/70.),(b-a)/420.)','dt=max(max(cell,sw/(70.*fine)),(b-a)/(420.*fine))').replace('i<520','i<1150').replace('float e=cell*1.1;','float e=cell*1.5;')
assert fs.count('fine')==3 and 'i<1150' in fs and 'cell*1.5' in fs
fs=fs.replace('ring*.6)','ring*.12)').replace('(.38+.72*max(0.,dot(n,L)))','(.40+.20*max(0.,-dot(n,F))+.58*max(0.,dot(n,L)))'); assert 'ring*.12' in fs and '.20*max' in fs
# solve ray/cylinder near the axis, where float precision is good
a='float A=dot(F.yz,F.yz),B=dot(ro.yz,F.yz),D=B*B-A*(dot(ro.yz,ro.yz)-sw*sw*1.001);'
assert a in fs; fs=fs.replace(a,'float A=dot(F.yz,F.yz),B=dot(ro.yz,F.yz); vec2 near=ro.yz-F.yz*(A>1e-6?B/A:0.); float D=A*(sw*sw*1.001-dot(near,near));')
a='float A2=dot(F.xy,F.xy),B2=dot(oc,F.xy),D2=B2*B2-A2*(dot(oc,oc)-tl.x*tl.x);'
assert a in fs; fs=fs.replace(a,'float A2=dot(F.xy,F.xy),B2=dot(oc,F.xy); vec2 n2=oc-F.xy*(A2>1e-5?B2/A2:0.); float D2=A2*(tl.x*tl.x-dot(n2,n2));')
assert 'ghost==1' in fs and 'k>=nl' in fs
fs=fs.replace("uniform vec2 grid;","uniform vec2 grid; uniform sampler2DArray PM; uniform int np; uniform vec4 pt[4]; uniform float prow;")
fs=fs.replace("float field(vec3 p, out int who){","""float prf(vec4 t,float d){ if(d<=t.y)return 0.; float dt=t.w>0.?t.z*cos(t.w):1e9; if(d>dt)return t.z-t.z*sin(t.w)+(d-dt)/tan(t.w); float e=min(d-t.y,t.z); return t.z-sqrt(max(0.,t.z*t.z-e*e)); }
float around(int k,float x,vec2 q){ // cut left by the turning passes
  float r=length(q),ph=atan(q.x,q.y),f=-1e9;
  for(int j=-2;j<=2;j++){ float s=j==0?0.:sign(float(j))*(abs(j)==1?.35:.8)*pt[k].x; if(abs(s)>=r)continue; float c=sqrt(r*r-s*s),a=ph-asin(s/r);
    f=max(f,c-texture(PM,vec3(x,(a/6.2831853*prow+.5)/prow,float(k))).r-prf(pt[k],abs(s))); }
  return max(f,-r-texture(PM,vec3(x,((ph+3.14159265)/6.2831853*prow+.5)/prow,float(k))).r); }
float field(vec3 p, out int who){""")
fs=fs.replace("if(w-h>f){f=w-h;who=k;} }","if(w-h>f){f=w-h;who=k;} }\n  for(int k=0;k<4;k++){ if(k>=np)break; float g=around(k,(p.x/cell+.5)/grid.x,q); if(g>f){f=g;who=20+k;} }")
assert fs.count('around(')==2 and 'who=20' in fs and 'uniform sampler2DArray PM' in fs
page=open('app/page.html').read()
page=page.replace('/*CORE*/',core).replace('/*SHADER*/',fs).replace('/*SHAPES*/',open('app/shapes.js').read())
assert '/*TOOLS*/null' in page
open('Indexed_3plus1_STL/App.htm','w').write(page)
open('app/standalone.html','w').write(page)
print(len(page))
