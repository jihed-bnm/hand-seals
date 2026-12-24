// Repeating water waves, made once at the start.
export function waves(){const N=256,g=(x,y,p,s)=>{x=(x%p+p)%p;y=(y%p+p)%p;let h=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,2246822519|0)|0;h=Math.imul(h^h>>>13,1274126177);const a=(h>>>16&255)/255*6.2832;return[Math.cos(a),Math.sin(a)]},f=t=>t*t*t*(t*(t*6-15)+10);
 const n=(x,y,p,s)=>{const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,d=(I,J)=>{const v=g(i+I,j+J,p,s);return v[0]*(a-I)+v[1]*(b-J)},u=f(a),v=f(b);const A=d(0,0),B=d(1,0),C=d(0,1),D=d(1,1);return A+(B-A)*u+(C-A)*v+(A-B-C+D)*u*v};
 const H=new Float32Array(N*N);for(let y=0;y<N;y++)for(let x=0;x<N;x++){let v=0,a=1,p=5;for(let o=0;o<4;o++){v+=a*n(x/N*p,y/N*p,p,o);a*=.46;p*=2}H[y*N+x]=v}
 const D=new Uint8Array(N*N*4),c=v=>Math.max(0,Math.min(255,Math.round(v)));for(let y=0;y<N;y++)for(let x=0;x<N;x++){const k=y*N+x,e=H[y*N+(x+1)%N]-H[y*N+(x+N-1)%N],w=H[((y+1)%N)*N+x]-H[((y+N-1)%N)*N+x];D.set([c(127.5+e*900),c(127.5+w*900),c(127.5+H[k]*175),255],k*4)}return[D,N]}
