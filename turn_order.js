/* Explicit pulls to zero are ordered even when they save no distance. */
const BattleTurnOrder=class {
  constructor(){
    this.sequence=0;
    this.zero=new Map();
    this.extra=[];
  }
  distance(clock,distance,source){
    if(distance>0){this.zero.delete(clock);return;}
    this.zero.set(clock,{sequence:++this.sequence,source});
  }
  choose(events){
    let first=null,priority=-Infinity;
    for(const event of events){
      if(!Number.isFinite(event.wait) || first && event.wait>first.wait)continue;
      const rank=event.beforeTurn?Infinity:event.wait===0?(this.zero.get(event.clock)?.sequence||0):0;
      if(!first || event.wait<first.wait || rank>priority){first=event;priority=rank;}
    }
    return first;
  }
};
if(typeof module!=="undefined")module.exports=BattleTurnOrder;
