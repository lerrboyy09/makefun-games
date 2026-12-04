import json,os,urllib.request as W
U=os.environ['MAKEFUN_ENV_URL']
G=[(1,-1),(1,1),(-1,-1),(-1,1)]
T=[[-1]*4 for _ in range(32)];P=[x[:]for x in T];MD={}
MM=[0]*32;KK=[0]*32;RA=[0,0,2,4,7,11,16,0]
for q in range(32):
 r=q>>2;f=(q&3)*2+(r&1);v=RA[r]+(3 if 2<=r<=5 and 2<=f<=5 else 0)-(f%7==0)
 if r==0:v+=4 if f==4 else 8 if f in(2,6) else 0
 MM[q]=v;KK[q]=3*(min(f,7-f)+min(r,7-r))-6
 for d,(a,b) in enumerate(G):
  y=f+b;x=r+a
  if 0<=x<8 and 0<=y<8:T[q][d]=x*4+(y>>1)
  y=f+2*b;x=r+2*a
  if 0<=x<8 and 0<=y<8:P[q][d]=x*4+(y>>1);MD[q*32+P[q][d]]=T[q][d]
CG=(15<<28,15)
def jm(f0,q,kg,ds,oc,th,tk,mv,sd):
 a=0
 for d in ds:
  l=P[q][d]
  if l<0 or oc>>l&1:continue
  m=T[q][d]
  if not th>>m&1:continue
  t=tk|1<<m;a=1
  if not kg and CG[sd]>>l&1:mv.append((f0,l,t,1))
  else:jm(f0,l,kg,ds,oc&~(1<<m),th&~(1<<m),t,mv,sd)
 if tk and not a:mv.append((f0,q,tk,0))
def gm(b,w,k,sd):
 oc=b|w;us,th=(b,w)if sd==0 else(w,b);mv=[];u=us
 while u:
  x=u&-u;q=x.bit_length()-1;u^=x;kg=k>>q&1;ds=(0,1,2,3)if kg else((2,3)if sd else(0,1))
  jm(q,q,kg,ds,oc^x,th,0,mv,sd)
 if len(mv):return mv
 u=us
 while u:
  x=u&-u;q=x.bit_length()-1;u^=x;kg=k>>q&1;ds=(0,1,2,3)if kg else((2,3)if sd else(0,1))
  for d in ds:
   t=T[q][d]
   if t>=0 and not oc>>t&1:mv.append((q,t,0,not kg and CG[sd]>>t&1))
 return mv[:]
def ay(b,w,k,sd,m):
 t=m[1];a=m[0];tk=m[2]
 if sd==0:b^=1<<t|1<<a;w&=~tk
 else:w^=1<<t|1<<a;b&=~tk
 k&=~tk
 if k>>a&1:k^=1<<t|1<<a
 elif m[3]:k|=1<<t
 return b,w,k
def vl(b,w,k,sd):
 V=175;n=b.bit_count()+w.bit_count();s=mt=0;m=b
 while m:
  x=m&-m;q=x.bit_length()-1;m^=x
  if k>>q&1:s+=V+KK[q];mt+=V
  else:s+=100+MM[q];mt+=100
 m=w
 while m:
  x=m&-m;q=31-(x.bit_length()-1);m^=x
  if k>>q&1:s-=V+KK[q];mt-=V
  else:s-=100+MM[q];mt-=100
 s+=int((24-n)*mt/96)
 return -s if sd else s
TB={};KR=[0]*256;HH=[0]*2048;NN=[0];AF=[0]
def ab(b,w,k,sd,qu,pl,dp,al,be,py):
 NN[0]+=1
 if NN[0]>=9000:AF[0]=1;return 0
 if pl>=400 or qu>=40:return 0
 mv=gm(b,w,k,sd)
 if not mv:return py-100000
 if dp<=0 and not mv[0][2]:return vl(b,w,k,sd)
 ky=qu<<97|sd<<96|k<<64|w<<32|b
 e=TB.get(ky);tm=None
 if e!=None and e[0]>=dp:
  sc=e[2]-(-py if e[2]<-90000 else py if e[2]>90000 else 0)
  if 1==e[1]:return sc
  if e[1]==2 and be<=sc:return sc
  if e[1]==3 and al>=sc:return sc
  tm=e[-1]
 def ok(z):
  if z==tm:return 1<<30
  if z[2]:return(1<<29)+z[2].bit_count()
  if z[3]:return 1<<28
  p=z[0]*32+z[1]
  return(1<<27)if p==KR[py*2]or p==KR[py*2+1]else HH[sd*1024+p]
 mv.sort(reverse=True,key=ok)
 a=al;bs=-100001;bm=None
 for m in mv:
  b2,w2,k2=ay(b,w,k,sd,m)
  s=-ab(b2,w2,k2,1-sd,0 if m[2] else qu+1,pl+1,dp-1,-be,-a,py+1)
  if AF[0]:return 0
  if bs<s:bs=s;bm=m
  if a<s:a=s
  if be<=a:
   if m[2]==0:
    p=m[1]+m[0]*32
    if p!=KR[py*2]:KR[py*2+1]=KR[py*2];KR[py*2]=p
    HH[sd*1024+p]+=dp*dp
   break
 if len(TB)>99999:TB.clear()
 TB[ky]=(dp,1 if al<bs<be else 2 if bs>=be else 3,bs+(py if bs>90000 else-py if bs<-90000 else 0),bm)
 return bs
def ck(b,w,k,sd,qu,pl,lg):
 if len(lg)<2:return lg[0]
 ms =[]
 for s in lg:
  tk=0;pa=tuple((ord(s[i])-97>>1)+(ord(s[i+1])-49)*4 for i in range(0,len(s),2))
  for i in range(len(pa)-1):
   c=pa[i+1];a=pa[i]
   if abs((c>>2)-(a>>2))==2:tk|=1<<MD[a*32+c]
  cr=not k>>pa[0]&1 and CG[sd]>>pa[-1]&1
  ms+=[(pa[0],pa[-1],tk,cr,s)]
 bm=ms[0][4];NN[0]=0;AF[0]=0
 for dp in range(1,11):
  ns =[]
  for i,m in enumerate(ms):
   b2,w2,k2=ay(b,w,k,sd,m)
   v=-ab(b2,w2,k2,1-sd,0 if m[2] else qu+1,pl+1,dp-1,-100001,100001,1)
   if AF[0]:break
   ns+=[(v,i)]
  if AF[0] or len(ns)<len(ms):break
  ns.sort(reverse=True);bm=ms[ns[0][1]][4];ms=[ms[j] for _,j in ns]
 return bm
def rq(p,dy):
 with W.urlopen(U+p,json.dumps(dy).encode()) as r:return json.load(r)
while 1:
 g=rq('/game',{})
 if g['status']=='done':break
 while g['status']=='your_move':
  s=g['position'].split();b=w=k=0
  for i,c in enumerate(list(s[0])):
   if 'b'==c:b=b|1<<i
   elif 'B'==c:b=b|1<<i;k=k|1<<i
   elif 'w'==c:w=w|1<<i
   elif 'W'==c:w=w|1<<i;k=k|1<<i
  g=rq('/move',{'game':g['game'],'move':ck(b,w,k,1 if s[1]=='w' else 0,int(s[2]),g['plies'],g['legal_moves'])})
