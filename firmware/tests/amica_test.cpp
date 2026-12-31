#include "../amica_pot/motion.h"
#include <cassert>
int main() {
  PotMotion p;
  p.update(500,0);
  assert(p.value==500 && p.direction==0);
  for(int t=1;t<200;t++){p.update(499+t%3,t*5);assert(p.direction==0);}
  for(int t=200;t<220;t++)p.update(500+(t-200)/2,t*5);
  assert(p.direction==1);
  for(int t=220;t<240;t++)p.update(200,t*5);
  assert(p.direction==-1);
  for(int t=240;t<300;t++)p.update(200,t*5);
  assert(p.direction==0 && p.value==200);
  p.update(1023,UINT32_MAX-8);
  assert(p.direction==1);
  p.update(p.value,50);
  assert(p.direction==1);
  p.update(p.value,200);
  assert(p.direction==0);
}
