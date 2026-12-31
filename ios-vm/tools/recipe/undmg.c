// undmg DMGFILE BASE RUNS OUT : RUNS is a text file "type sector count offset length" (sorted), decodes every lzfse run to its place
#define _GNU_SOURCE
#include "lzfse.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <fcntl.h>
#include <pthread.h>
typedef struct{unsigned t;long long s,c,o,l;}R; static R*r;static int n,next_;static int in,out;static long long base;static pthread_mutex_t m=PTHREAD_MUTEX_INITIALIZER;static int bad;
static void*w(void*a){uint8_t*ib=malloc(4<<20),*ob=malloc((1<<20)+4096),*sc=malloc(lzfse_decode_scratch_size());for(;;){pthread_mutex_lock(&m);int i=next_++;pthread_mutex_unlock(&m);if(i>=n)break;R*x=r+i;if(x->t!=0x80000007u)continue;
 long long g=0;while(g<x->l){long k=pread(in,ib+g,x->l-g,base+x->o+g);if(k<=0){bad++;break;}g+=k;}
 size_t z=lzfse_decode_buffer(ob,(1<<20)+4096,ib,x->l,sc);if((long long)z!=x->c*512){fprintf(stderr,"run %d: %zu != %lld\n",i,z,x->c*512);bad++;continue;}
 // keep holes for zero pages
 for(size_t p=0;p<z;p+=65536){size_t q=z-p<65536?z-p:65536;int nz=0;for(size_t j=0;j<q;j+=8)if(*(uint64_t*)(ob+p+j)){nz=1;break;}if(nz&&pwrite(out,ob+p,q,x->s*512+p)!=(long)q)bad++;}}
 return 0;}
int main(int c,char**v){in=open(v[1],O_RDONLY);base=atoll(v[2]);FILE*f=fopen(v[3],"r");r=malloc(sizeof(R)*20000);while(fscanf(f,"%u %lld %lld %lld %lld",&r[n].t,&r[n].s,&r[n].c,&r[n].o,&r[n].l)==5)n++;
 out=open(v[4],O_RDWR|O_CREAT|O_TRUNC,0644);long long end=0;for(int i=0;i<n;i++)if((r[i].s+r[i].c)*512>end)end=(r[i].s+r[i].c)*512;if(ftruncate(out,end))return 1;int nt=c>5?atoi(v[5]):2;pthread_t t[16];for(int i=0;i<nt;i++)pthread_create(t+i,0,w,0);for(int i=0;i<nt;i++)pthread_join(t[i],0);printf("%d runs, size %lld, bad %d\n",n,end,bad);return bad!=0;}
