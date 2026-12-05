/** Original slow overcast/open-sky lighting study, in scene-linear values.
 * One shared state drives ground lighting and water reflection, never exposure
 * flashes or camera movement. This is art direction, not a weather forecast. */
export function lightCycleAmount(time,period=24){
 if(!Number.isFinite(time))return 0;period=Number.isFinite(period)?Math.max(8,Math.min(60,period)):24;
 const phase=((time%period)+period)%period/period;
 return .5-.5*Math.cos(phase*Math.PI*2);
}
export function lightCycleLighting(look,time){
 const a=lightCycleAmount(time,look.lightCycle?.period??24);
 return {sky:look.sky.map((v,i)=>v*[1+.15*a,1+.07*a,1-.06*a][i]),skyPower:look.skyPower*(.65+.35*a),sunPower:look.sunPower*(.10+1.10*a),environmentTint:look.environmentTint.map((v,i)=>v*[1+.16*a,1+.06*a,1-.08*a][i]),environmentGain:look.environmentGain*(.70+.30*a),environmentStrength:look.environmentStrength*(.70+.30*a)};
}
