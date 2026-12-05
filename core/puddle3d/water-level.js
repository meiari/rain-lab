/** A deliberately slow accumulation study, not a hydrology forecast. Metres/s. */
export class PuddleLevel {
 constructor({min=-.036,max=-.0007,rise=.0002,evaporation=.000006,initial=0}={}){
  this.min=min;this.max=max;this.rise=rise;this.evaporation=evaporation;this.value=min;this.seek(initial);
 }
 get stage(){return (this.value-this.min)/(this.max-this.min);}
 seek(stage){if(!Number.isFinite(stage))return this.value;this.value=this.min+(this.max-this.min)*Math.min(1,Math.max(0,stage));return this.value;}
 advance(dt,intensity){if(!Number.isFinite(dt)||dt<=0||!Number.isFinite(intensity))return this.value;const gain=this.rise*Math.min(2,Math.max(0,intensity))-this.evaporation;this.value=Math.min(this.max,Math.max(this.min,this.value+Math.min(dt,1)*gain));return this.value;}
}
