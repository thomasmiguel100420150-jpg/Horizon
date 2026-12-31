// blockmap SRC SRCOFF DST OUT : for every used 4K block of DST says which 4K block of SRC (from byte SRCOFF) holds the same bytes.
// Output: "Z dst n" zero, "C dst src n" copy, "N dst n" no match.
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/stat.h>
#define B 4096
typedef uint64_t u;
static u h(const uint8_t*p){const u*q=(const u*)p;u a=0x9E3779B97F4A7C15ull,b=0xC2B2AE3D27D4EB4Full;for(int i=0;i<B/8;i+=2){a=(a^q[i])*0xff51afd7ed558ccdull;a^=a>>32;b=(b^q[i+1])*0xc4ceb9fe1a85ec53ull;b^=b>>29;}return a^(b<<1|b>>63);}
static int zero(const uint8_t*p){const u*q=(const u*)p;for(int i=0;i<B/8;i++)if(q[i])return 0;return 1;}
int main(int c,char**v){
 int s=open(v[1],O_RDONLY),d=open(v[3],O_RDONLY);struct stat a,b;fstat(s,&a);fstat(d,&b);long off=atol(v[2]);
 uint8_t*sm=mmap(0,a.st_size,PROT_READ,MAP_SHARED,s,0),*dm=mmap(0,b.st_size,PROT_READ,MAP_SHARED,d,0);madvise(sm,a.st_size,MADV_SEQUENTIAL);
 u ns=(a.st_size-off)/B,cap=1<<22;while(cap<ns*2)cap*=2;uint32_t*t=malloc(cap*4);memset(t,255,cap*4);u*hs=malloc(ns*8);
 for(u i=0;i<ns;i++){const uint8_t*p=sm+off+i*B;if(zero(p)){hs[i]=0;continue;}u x=h(p);hs[i]=x;u k=x&(cap-1);while(t[k]!=~0u&&!(hs[t[k]]==x))k=(k+1)&(cap-1);if(t[k]==~0u)t[k]=i;}
 FILE*o=fopen(v[4],"w");char ty=0;u rd=0,rs=0,rn=0;u cz=0,cc=0,cn=0;
 #define FL if(rn){if(ty=='C')fprintf(o,"C %lu %lu %lu\n",rd,rs,rn);else fprintf(o,"%c %lu %lu\n",ty,rd,rn);}
 off_t p=0;while((p=lseek(d,p,SEEK_DATA))>=0){off_t e=lseek(d,p,SEEK_HOLE);p&=~(off_t)(B-1);
  for(u i=p/B;i<(e+B-1)/B;i++){const uint8_t*q=dm+i*B;char n;u sb=0;if(zero(q)){n='Z';cz++;}else{
    if(ty=='C'&&rn&&i==rd+rn&&rs+rn<ns&&!memcmp(sm+off+(rs+rn)*B,q,B)){n='C';sb=rs+rn;}
    else{u x=h(q),k=x&(cap-1);while(t[k]!=~0u&&hs[t[k]]!=x)k=(k+1)&(cap-1);if(t[k]!=~0u&&!memcmp(sm+off+(u)t[k]*B,q,B)){n='C';sb=t[k];}else n='N';}
    if(n=='C')cc++;else cn++;}
   if(rn&&n==ty&&i==rd+rn&&(n!='C'||sb==rs+rn))rn++;else{FL ty=n;rd=i;rs=sb;rn=1;}}
  p=e;}
 FL fclose(o);printf("zero %lu copied %lu (%.1f MB) not found %lu (%.1f MB)\n",cz,cc,cc*B/1e6,cn,cn*B/1e6);}
