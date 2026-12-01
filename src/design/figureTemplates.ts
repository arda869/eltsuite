import { CHART_PALETTE, type ChartFigure, type Figure, type MapFigure, type MapItem, type MapItemKind, type Point } from './figures';

export type FigurePreset = { id:string; name:string; about:string; figure:Figure };
const s=(name:string,values:number[],i:number,dashed=false)=>({name,values,color:CHART_PALETTE[i],dashed});
const chart=(chart:ChartFigure['chart'],title:string,categories:string[],series:ChartFigure['series'],rest:Partial<ChartFigure>={}):ChartFigure=>({kind:'chart',chart,title,categories,series,...rest});
let counter=0;
const p=(kind:MapItemKind,x:number,y:number,w=.1,h=.1,label?:string,icon?:string):MapItem=>({id:`m${++counter}`,kind,x,y,w,h,label,icon});
const route=(kind:MapItemKind,points:[number,number][],label?:string):MapItem=>({id:`m${++counter}`,kind,points:points.map(([x,y])=>({x,y})),label});
const compass=(x=.91,y=.15)=>p('compass',x,y);
const tree=(x:number,y:number)=>p('tree',x,y);
const building=(x:number,y:number,w:number,h:number,label:string)=>p('building',x,y,w,h,label);
const marker=(x:number,y:number,label:string)=>p('marker',x,y,.05,.05,label);
const icon=(x:number,y:number,label:string,key:string)=>p('icon',x,y,.08,.08,label,key);
const map=(title:string,items:MapItem[]):MapFigure=>({kind:'map',title,items,showBorder:true});

export const CHART_PRESETS:FigurePreset[]=[
  {id:'grouped-bars',name:'Grouped columns',about:'Compare several groups across categories',figure:chart('bars','Coffee and tea habits by city',['Sydney','Melbourne','Brisbane','Adelaide','Hobart'],[s('Fresh coffee',[44,43,34,35,39],0),s('Instant coffee',[46,49,53,50,54],1),s('Visited a café',[61,64,56,50,63],2)],{unit:'%',min:20,max:70,step:10,yLabel:'Percentage of residents'})},
  {id:'horizontal-bars',name:'Horizontal bars',about:'Long category names remain easy to read',figure:chart('bars','Average weekly spending by families',['Food','Housing','Fuel and power','Clothing and footwear','Household goods','Personal goods','Transport','Leisure'],[s('1968',[35,10,6,10,8,8,8,9],0),s('2018',[17,19,4,5,8,4,14,22],1)],{horizontal:true,unit:'%',max:40,step:10,xLabel:'Share of weekly income'})},
  {id:'line',name:'Line graph',about:'Track two trends over time',figure:chart('lines','Shop openings and closures',['2011','2012','2013','2014','2015','2016','2017','2018'],[s('Closures',[6400,5900,7200,6500,600,5200,5000,5200],0),s('Openings',[8500,3900,5000,6200,4000,4000,4200,3000],1,true)],{max:9000,step:1000,yLabel:'Number of shops'})},
  {id:'multi-line',name:'Multiple lines',about:'Compare three or more changing series',figure:chart('lines','Households with electrical appliances',['1920','1940','1960','1980','2000','2019'],[s('Washing machine',[40,60,70,65,70,75],0),s('Refrigerator',[0,55,90,100,100,100],1),s('Vacuum cleaner',[30,50,70,90,100,100],2,true)],{unit:'%',max:100,step:20,yLabel:'Percentage of households'})},
  {id:'visitors-line',name:'Visitor trends',about:'Compare three visitor totals over time',figure:chart('lines','Tourists visiting a Caribbean island (2010–2017)',['2010','2011','2012','2013','2014','2015','2016','2017'],[s('Visitors staying on cruise ships',[.25,.5,.25,.5,1,1.25,1.5,2],0,true),s('Visitors staying on island',[.75,.75,1.25,1.5,1.5,1.5,1.25,1.5],1,true),s('Total',[1,1.25,1.5,2,2.5,2.75,2.75,3.5],2)],{max:4,step:.5,yLabel:'Millions of visitors'})},
  {id:'pie',name:'Pie chart',about:'Show how one total is divided',figure:chart('pie','Destinations after graduation',['Full-time work','Part-time work','Part-time work + postgraduate study','Full-time postgraduate study','Unemployed','Not known'],[s('Graduates',[52,15,5,8,12,8],0)])},
  {id:'many-pies',name:'Side-by-side pies',about:'Compare shares across years or subjects',figure:chart('pie','Police budget: how the money was spent',['Salaries','Technology','Buildings and transport'],[s('2017',[75,8,17],0),s('2018',[69,14,17],0)])},
  {id:'three-pies',name:'Three pie charts',about:'Compare the same categories in three totals',figure:chart('pie','Nutrients in typical meals',['Breakfast','Lunch','Dinner','Snacks'],[s('Sodium',[14,29,43,14],0),s('Saturated fat',[16,26,37,21],0),s('Added sugar',[16,19,23,42],0)])},
  {id:'table',name:'Data table',about:'A neat table of figures and units',figure:chart('table','Police budget sources',['National government','Local taxes','Other sources','Total'],[s('2017',[175.5,91.2,38,304.7],0),s('2018',[177.8,102.3,38.5,318.6],1)],{unit:'m'})},
  {id:'change-table',name:'Percentage change table',about:'Show the rise or fall for each category',figure:chart('table','Percentage change in export values',['Petroleum products','Engineered goods','Gems and jewellery','Agricultural products','Textiles'],[s('2015–2016',[3,8.5,-5.18,.81,15.24],0)],{unit:'%'})},
];

export const CHART_COMBINATIONS = [
  {
    id:'police-budget',name:'Budget table and pie charts',
    about:'Sources of funding above two spending breakdowns',
    top:CHART_PRESETS.find(x=>x.id==='table')!.figure as ChartFigure,
    bottom:CHART_PRESETS.find(x=>x.id==='many-pies')!.figure as ChartFigure,
  },
  {
    id:'export-change',name:'Bar chart and change table',
    about:'Values by category with a comparison table',
    top:chart('bars','Export earnings (2015–2016)',['Petroleum products','Engineered goods','Gems and jewellery','Agricultural products','Textiles'],[s('2015',[61,57,43,31,25],0),s('2016',[63,62,41,31.25,31],1)],{max:70,step:10,yLabel:'$ billions'}),
    bottom:CHART_PRESETS.find(x=>x.id==='change-table')!.figure as ChartFigure,
  },
  {
    id:'graduate-outcomes',name:'Pie chart and salary table',
    about:'Destinations above an employment comparison',
    top:CHART_PRESETS.find(x=>x.id==='pie')!.figure as ChartFigure,
    bottom:chart('table','Salaries after five years',['Freelance consultants','Government sector','Private companies'],[s('$25–49k',[5,5,10],0),s('$50–74k',[15,15,35],1),s('$75–99k',[40,30,25],2),s('$100k+',[40,50,30],3)],{unit:'%'}),
  },
  {
    id:'household-trends',name:'Two related line graphs',
    about:'Appliance ownership above housework hours',
    top:CHART_PRESETS.find(x=>x.id==='multi-line')!.figure as ChartFigure,
    bottom:chart('lines','Housework hours per week',['1920','1940','1960','1980','2000','2019'],[s('Hours per week',[50,35,20,15,15,12],0)],{max:60,step:10,yLabel:'Hours per household'}),
  },
];

// Ready-made maps in the style of exam and coursebook plans: similar to the kinds of map teachers
// meet (sites with lettered buildings, floor plans, farms then and now, towns before and after,
// airports, parks, castles and traffic plans), with places and names of their own.
type Opt=Partial<Omit<MapItem,'id'|'kind'>>;
const it=(kind:MapItemKind,o:Opt={}):MapItem=>({id:`m${++counter}`,kind,...o});
const at=(kind:MapItemKind,x:number,y:number,w:number,h:number,label='',o:Opt={})=>it(kind,{x,y,w,h,label,...o});
const line=(kind:MapItemKind,pts:[number,number][],label='',o:Opt={})=>it(kind,{points:pts.map(([x,y])=>({x,y})),label,...o});
const box=(x:number,y:number,w:number,h:number,label='',o:Opt={})=>at('building',x,y,w,h,label,o);
const room=(x:number,y:number,w:number,h:number,label='',o:Opt={})=>at('room',x,y,w,h,label,o);
const area=(pts:[number,number][],label='',o:Opt={})=>it('area',{points:pts.map(([x,y])=>({x,y})),label,...o});
const letter=(x:number,y:number,l:string,style='circle',o:Opt={})=>at('marker',x,y,.05,.05,l,{style,...o});
const sym=(x:number,y:number,key:string,label='',o:Opt={})=>at('icon',x,y,.06,.08,label,{icon:key,...o});
const tr=(x:number,y:number,o:Opt={})=>at('tree',x,y,.06,.09,'',o);
const words=(x:number,y:number,label:string,o:Opt={})=>at('label',x,y,.1,.04,label,o);
const N=(x=.92,y=.14,o:Opt={})=>at('compass',x,y,.06,.08,'',o);
const keyOf=(x:number,y:number,entries:{sym:string;label:string}[],o:Opt={})=>at('key',x,y,.2,.1,'Key',{entries,...o});
const ring=(cx:number,cy:number,rx:number,ry:number,n=20):[number,number][]=>Array.from({length:n+1},(_,i)=>[cx+Math.cos(i/n*Math.PI*2)*rx,cy+Math.sin(i/n*Math.PI*2)*ry]);
const pair=(title:string,a:string,b:string,first:MapItem[],second:MapItem[]):MapFigure=>({kind:'map',title,panels:[{title:a},{title:b}],items:[...first.map(i=>({...i,panel:0 as const})),...second.map(i=>({...i,panel:1 as const}))],showBorder:true});

const quarry=map('Hartley Quarry Museum',[
  area([[.03,.06],[.97,.06],[.97,.95],[.6,.95],[.6,.86],[.03,.86]],'',{pattern:'none'}),
  box(.1,.18,.07,.1,'',{}),letter(.1,.18,'A'),
  box(.12,.42,.1,.13,'Pump house'),box(.27,.42,.16,.13,''),letter(.27,.42,'B'),
  box(.42,.18,.09,.12,''),letter(.42,.18,'C'),
  box(.69,.24,.2,.24,''),letter(.69,.24,'D'),
  box(.12,.72,.09,.24,''),letter(.12,.72,'E'),
  box(.46,.47,.14,.16,''),letter(.46,.47,'F'),
  box(.42,.78,.2,.16,'Visitor centre'),letter(.37,.82,'G'),box(.55,.78,.07,.16,'Shop'),
  box(.75,.56,.08,.12,''),letter(.75,.56,'H'),box(.8,.8,.15,.15,'Car park'),
  line('footpath',[[.17,.66],[.24,.62],[.33,.72]],'',{style:'double'}),line('footpath',[[.24,.62],[.24,.5]],'',{style:'double'}),
  line('footpath',[[.75,.62],[.75,.72]],'',{style:'double'}),line('footpath',[[.62,.8],[.72,.8]],'',{style:'double'}),
  keyOf(.3,.93,[{sym:'path',label:'Covered walkway'}],{w:.22}),N(.9,.12)
]);
const cafeBefore=[
  line('wall',[[.06,.05],[.94,.05],[.94,.9],[.06,.9],[.06,.05]],'',{style:'thin'}),
  room(.25,.17,.36,.2,'Kitchen'),room(.3,.33,.24,.1,'Serving counter'),
  room(.72,.2,.32,.24,'Staff room'),sym(.64,.25,'tablechairs','',{iconStyle:'plain',w:.08,h:.08}),sym(.8,.25,'tablechairs','',{iconStyle:'plain',w:.08,h:.08}),
  words(.5,.6,'Tables and chairs'),...[[.25,.5],[.4,.72],[.62,.5],[.75,.72]].map(([x,y])=>sym(x,y,'tablechairs','',{iconStyle:'plain',w:.1,h:.1})),
  room(.83,.83,.18,.1,'Toilets'),room(.92,.5,.05,.12,'Bins',{}),at('door',.08,.62,.05,.06),at('door',.94,.3,.05,.06,'',{rotation:90}),
];
const cafeToday=[
  line('wall',[[.06,.05],[.94,.05],[.94,.78],[.06,.78],[.06,.05]],'',{style:'thin'}),
  room(.25,.15,.36,.18,'Kitchen'),room(.25,.3,.24,.1,'Hot food'),
  room(.62,.22,.18,.16,'Takeaway'),room(.84,.22,.16,.16,'Coffee bar'),
  room(.11,.46,.07,.24,'Salad bar',{}),words(.5,.48,'Tables and chairs'),...[[.32,.6],[.5,.62],[.68,.6]].map(([x,y])=>sym(x,y,'tablechairs','',{iconStyle:'plain',w:.1,h:.1})),
  room(.83,.72,.18,.1,'Toilets'),room(.91,.47,.05,.14,'Recycling'),at('door',.3,.78,.05,.06,'',{rotation:180}),
  room(.08,.91,.08,.12,'BBQ'),words(.55,.95,'Outdoor seating'),...[[.28,.89],[.42,.89],[.7,.89],[.84,.89]].map(([x,y])=>sym(x,y,'longtable','',{iconStyle:'plain',w:.1,h:.09})),
];
const farmThen=[
  line('road',[[0,.3],[.16,.22],[.3,.1],[.45,0]],'Main road',{style:'main'}),
  line('river',[[.02,.4],[.2,.7],[.45,.9],[.75,.96],[1,.9]],'River',{style:'line'}),
  area([[.05,.34],[.24,.22],[.34,.36],[.14,.5]],'Fruit trees'),area([[.14,.5],[.34,.36],[.44,.52],[.26,.66]],'Soft fruit'),
  area([[.26,.66],[.44,.52],[.56,.66],[.42,.82]],'Vegetables'),area([[.36,.1],[.96,.1],[.96,.44],[.58,.48]],'Sheep'),
  line('road',[[.3,.12],[.5,.42],[.66,.5],[.98,.48]],'Track',{style:'track'}),
  box(.8,.6,.2,.08,'Barn'),box(.72,.74,.2,.08,'Farmhouse'),box(.72,.88,.14,.08,'Chickens',{dashed:true}),
];
const farmNow=[
  line('road',[[0,.3],[.16,.22],[.3,.1],[.45,0]],'Main road',{style:'main'}),
  line('river',[[.02,.4],[.2,.7],[.45,.9],[.75,.96],[1,.9]],'River',{style:'line'}),
  area([[.05,.34],[.24,.22],[.34,.36],[.14,.5]],'Fruit trees'),area([[.14,.5],[.34,.36],[.44,.52],[.26,.66]],'Soft fruit'),
  area([[.26,.66],[.44,.52],[.56,.66],[.42,.82]],'Vegetables'),
  line('road',[[.3,.12],[.5,.42],[.66,.5],[.98,.48]],'Road'),
  box(.42,.18,.14,.08,'Farm shop'),box(.6,.14,.14,.08,'Car park'),area([[.6,.24],[.82,.24],[.82,.42],[.6,.42]]),words(.71,.28,'Camping field'),sym(.66,.37,'tent','',{iconStyle:'plain',w:.06,h:.07}),sym(.76,.37,'tent','',{iconStyle:'plain',w:.06,h:.07}),
  ...[[.88,.12],[.94,.22],[.88,.32]].map(([x,y])=>sym(x,y,'solar','',{iconStyle:'plain',w:.05,h:.07})),words(.85,.04,'Solar panels'),
  box(.82,.6,.26,.08,'Holiday cottages'),box(.72,.74,.2,.08,'Farmhouse'),box(.58,.86,.1,.08,'Barn'),box(.8,.88,.14,.08,'Chickens',{dashed:true}),
];
const dig=map('Castleton heritage dig',[
  line('river',[[.06,.1],[.35,.04],[.62,.08],[.82,.22],[.94,.45],[.96,1]],'River'),
  line('wall',[[.2,.24],[.56,.24],[.62,.3],[.62,.78],[.56,.84],[.2,.84],[.14,.78],[.14,.3],[.2,.24]]),
  words(.06,.5,'Castle\nwalls'),box(.42,.17,.05,.05,''),letter(.42,.17,'A','square'),box(.24,.5,.1,.08,''),letter(.24,.5,'B','square'),box(.48,.4,.06,.1,''),letter(.48,.4,'C','square'),
  box(.3,.68,.1,.14,''),letter(.3,.68,'D','square'),box(.47,.68,.12,.14,'Current dig'),box(.74,.5,.05,.06,''),letter(.74,.5,'E','square'),letter(.08,.82,'F','square'),
  ...[[.08,.24],[.12,.18],[.7,.3],[.76,.38],[.8,.3],[.72,.62],[.82,.6],[.86,.7]].map(([x,y])=>tr(x,y)),
  ...[[.14,.36],[.4,.3],[.56,.9]].map(([x,y])=>sym(x,y,'infoboard','',{iconStyle:'plain',w:.045,h:.06})),
  line('footpath',[[.48,.86],[.48,.84]]),letter(.68,.84,'You are here','here'),
  keyOf(.18,.93,[{sym:'icon:infoboard',label:'Information board'}],{w:.24}),N(.9,.82)
]);
const industryNow=[
  line('river',[[0,.1],[.3,.08],[.6,.14],[1,.1]],'River'),words(.5,.02,'Farmland'),
  line('road',[[0,.96],[1,.96]]),line('road',[[.5,.96],[.5,.52]]),line('road',[[.5,.52],[.94,.52]]),at('roundabout',.5,.52,.14,.12),
  line('footpath',[[.1,.24],[.1,.72]]),words(.05,.5,'Town',{rotation:-90}),
  ...[[.36,.3,0],[.62,.3,0],[.78,.42,0],[.66,.62,0],[.84,.62,0],[.34,.62,-25]].map(([x,y,r])=>box(x,y,.12,.05,'',{pattern:'hatch',rotation:r})),
  keyOf(.76,.84,[{sym:'hatch',label:'Factory'}],{w:.36}),N(.84,.24)
];
const industryPlan=[
  line('river',[[0,.1],[.3,.08],[.6,.14],[1,.1]],'River'),words(.7,.04,'Farmland'),
  line('road',[[0,.96],[1,.96]]),line('road',[[.5,.96],[.5,.04]]),line('road',[[.5,.52],[.94,.52]]),line('road',[[.08,.66],[.5,.52]]),
  at('roundabout',.5,.52,.14,.12),at('roundabout',.5,.96,.1,.08),
  line('footpath',[[.1,.24],[.1,.72]]),words(.05,.5,'Town',{rotation:-90}),box(.5,.03,.18,.04,'',{pattern:'cross'}),
  ...[[.26,.36,-30],[.36,.3,-30],[.3,.78,0],[.62,.62,0],[.84,.62,0]].map(([x,y,r])=>box(x,y,.12,.05,'',{pattern:'cross',rotation:r})),
  box(.3,.6,.14,.05,'Shops',{rotation:35}),box(.64,.74,.12,.05,'Clinic',{rotation:-35}),box(.76,.36,.18,.09,'Playground'),box(.9,.66,.08,.16,'School'),
  keyOf(.76,.84,[{sym:'cross',label:'Housing'}],{w:.36}),N(.84,.24)
];
const works=map('Plan of Whitmore Works',[
  room(.48,.24,.62,.34,'Production hall'),
  ...[[.24,.48,'A'],[.4,.48,'B'],[.24,.6,'C'],[.4,.6,'D'],[.24,.72,'E']].map(([x,y,l])=>room(Number(x),Number(y),.14,.11,String(l))),
  room(.66,.52,.14,.18,'F'),room(.66,.72,.14,.18,'G'),line('wall',[[.33,.66],[.33,.8],[.55,.8],[.55,.66]],'',{style:'thin'}),words(.44,.73,'Open courtyard'),
  ...[[.22,.86,'H'],[.36,.86,'I'],[.5,.86,'J']].map(([x,y,l])=>room(Number(x),Number(y),.12,.1,String(l))),room(.68,.86,.18,.1,'Reception'),
  line('road',[[.04,.97],[.84,.97]],'Main road',{style:'grey'}),line('road',[[.81,.97],[.81,.42],[.9,.4],[.95,.48],[.93,.6],[.85,.62]],'Service road',{style:'grey'}),tr(.9,.5),
  ...[.45,.56,.67,.78].map(y=>tr(.07,y)),N(.94,.14)
]);
const airportNow=[
  box(.5,.72,.82,.34,''),line('wall',[[.5,.55],[.5,.24]],'',{style:'thin'}),box(.5,.18,.22,.14,''),
  ...[1,2,3,4].map((n,i)=>words(.34,.32-i*.06,String(n))),...[5,6,7,8].map((n,i)=>words(.66,.14+i*.06,String(n))),
  words(.3,.6,'Security'),words(.7,.6,'Passport control'),line('wall',[[.5,.55],[.5,.89]],'',{style:'thin'}),
  sym(.22,.76,'checkin','',{w:.05,h:.06}),sym(.78,.72,'café','',{w:.05,h:.06}),words(.28,.94,'Departures'),words(.72,.94,'Arrivals'),
];
const airportAfter=[
  box(.5,.72,.86,.34,''),line('wall',[[.5,.55],[.5,.24],[.18,.06]],'',{style:'thin'}),line('wall',[[.5,.24],[.82,.06]],'',{style:'thin'}),
  ...[1,2,3,4,5].map((n,i)=>words(.36-i*.05,.22-i*.03,String(n))),...[6,7,8,9,10].map((n,i)=>words(.64+i*.05,.22-i*.03,String(n))),
  sym(.5,.38,'train','',{w:.05,h:.06}),words(.3,.6,'Security'),words(.7,.6,'Passport control'),line('wall',[[.5,.55],[.5,.89]],'',{style:'thin'}),
  sym(.16,.72,'checkin','',{w:.05,h:.06}),sym(.28,.8,'baggage','',{w:.05,h:.06}),sym(.62,.72,'café','',{w:.05,h:.06}),sym(.74,.8,'atm','',{w:.05,h:.06}),sym(.86,.72,'car','',{w:.05,h:.06}),
  words(.28,.94,'Departures'),words(.72,.94,'Arrivals'),
];
const recreation=map('Elm Lane recreation ground',[
  line('river',[[0,.06],[1,.06]],'River',{style:'waves'}),line('road',[[0,.95],[1,.95]],'Road',{style:'grey'}),
  area([[.12,.12],[.88,.12],[.88,.9],[.12,.9]]),words(.05,.4,'Field'),
  box(.24,.2,.16,.12,''),letter(.24,.2,'A','plain'),box(.14,.3,.04,.04,''),letter(.13,.3,'B','plain'),
  line('footpath',[[.33,.24],[.36,.36],[.33,.5]]),line('footpath',[[.33,.24],[.52,.24],[.52,.12]]),
  box(.36,.6,.12,.2,'Village hall'),letter(.18,.62,'C','plain'),letter(.36,.36,'D','plain'),letter(.56,.46,'E','plain'),
  box(.62,.18,.06,.08,''),letter(.62,.18,'F','plain'),...[.2,.32,.44,.56,.68].map(y=>tr(.78,y)),letter(.86,.42,'G','plain'),
  box(.68,.84,.18,.06,''),letter(.68,.84,'H','plain'),letter(.46,.84,'I','plain'),...[[.5,.82],[.56,.82]].map(([x,y])=>tr(x,y)),
  keyOf(.12,.78,[{sym:'path',label:'Footpath'}],{w:.16}),N(.95,.3)
]);
const park=map('Ashby Park',[
  line('river',[[0,.1],[.4,.06],[.7,.08],[1,.04]],'River',{style:'line'}),
  line('road',[[.04,.18],[.96,.18],[.96,.94],[.04,.94],[.04,.18]],'',{style:'track'}),
  line('road',[[.22,.2],[.3,.38],[.62,.38],[.84,.24]],'',{style:'track'}),line('road',[[.04,.56],[.38,.56]],'',{style:'track'}),line('road',[[.62,.56],[.96,.56]],'',{style:'track'}),
  line('road',[[.5,.44],[.5,.2]],'',{style:'track'}),line('road',[[.5,.68],[.5,.94]],'',{style:'track'}),line('road',[[.3,.38],[.22,.8],[.38,.9]],'',{style:'track'}),line('road',[[.62,.38],[.8,.84]],'',{style:'track'}),
  at('water',.5,.56,.2,.2,'Duck pond'),words(.06,.66,'West\ngate'),words(.96,.66,'East\ngate'),words(.5,.99,'South gate'),
  ...[['A',.16,.24],['B',.4,.24],['C',.8,.3],['D',.32,.6],['E',.5,.36],['F',.76,.6],['G',.12,.86],['H',.42,.8],['I',.72,.8]].map(([l,x,y])=>letter(Number(x),Number(y),String(l),'square')),N(.95,.12,{style:'arrow'})
]);
const gardens=map('Hill View Gardens',[
  area([[.04,.12],[.92,.12],[.92,.92],[.04,.92]]),line('road',[[.22,.92],[.12,.6],[.3,.3],[.4,.12]],'',{style:'track'}),
  line('road',[[.3,.3],[.66,.26],[.8,.4],[.72,.66],[.6,.92]],'',{style:'track'}),at('water',.46,.56,.26,.18,'Boating lake'),
  box(.32,.36,.13,.07,'Old library'),box(.66,.18,.24,.06,'Adventure playground'),box(.82,.62,.16,.06,'Glass houses'),
  ...[[.24,.24],[.3,.2],[.2,.78],[.32,.82],[.74,.78],[.86,.76],[.92,.72]].map(([x,y])=>tr(x,y)),
  box(.4,.07,.12,.06,'North gate'),box(.62,.97,.12,.06,'South gate'),
  ...[['A',.12,.3,],['B',.52,.16],['C',.96,.16],['D',.44,.36],['E',.84,.3],['F',.86,.52],['G',.48,.82],['H',.82,.84]].map(([l,x,y])=>letter(Number(x),Number(y),String(l),'square')),N(.97,.4)
]);
const castle=map('Kenmore Castle',[
  line('river',[[.98,.14],[.7,.08],[.4,.1],[.18,.24],[.1,.5],[.14,.75],[.04,.98]],'River',{style:'waves'}),
  line('bridge',[[.82,.06],[.86,.16]]),line('bridge',[[.08,.84],[.16,.86]]),
  line('wall',ring(.5,.5,.16,.24,28)),at('tower',.37,.36,.07,.09),at('tower',.63,.36,.07,.09,'Tower'),at('tower',.37,.66,.07,.09),at('tower',.63,.66,.07,.09),
  at('tower',.44,.48,.12,.16,'Great Hall'),at('gate',.5,.26,.04,.04,'North gate'),at('gate',.5,.74,.04,.04,'South gate'),
  line('footpath',[[.5,.95],[.5,.76]],'',{style:'double'}),line('footpath',[[.5,.86],[.78,.82],[.88,.5],[.84,.2]],'',{style:'double'}),line('footpath',[[.42,.86],[.22,.86],[.12,.86]],'',{style:'double'}),
  box(.5,.97,.18,.05,'Main entrance'),
  ...[['A',.86,.04],['B',.56,.26],['C',.64,.58],['D',.22,.42],['E',.42,.62],['F',.92,.44],['G',.04,.66],['H',.46,.8]].map(([l,x,y])=>letter(Number(x),Number(y),String(l),'square')),N(.08,.12)
]);
const traffic=map('Proposed traffic changes in Hadley',[
  line('road',[[.06,.98],[.06,.6],[0,.4]],'Station Road'),line('road',[[.08,.88],[.3,.7],[.58,.66],[.8,.66]],'High Street'),
  line('road',[[.37,.66],[.37,.4]],''),line('road',[[.96,0],[.82,.2],[.9,.42],[.84,.66],[.86,1]],'Church Road'),line('road',[[.84,.38],[.96,.38]],''),
  box(.3,.52,.1,.07,'Bank'),box(.58,.54,.13,.07,'Pharmacy'),box(.5,.8,.16,.08,'Supermarket'),box(.92,.26,.12,.07,'School'),box(.94,.82,.12,.07,'Market'),
  box(.18,.88,.12,.06,'Library',{rotation:-30}),
  ...[['A',.06,.74],['B',.18,.78],['C',.37,.5],['D',.58,.66],['E',.74,.66],['F',.92,.06],['G',.82,.2],['H',.9,.48],['I',.84,.82]].map(([l,x,y])=>letter(Number(x),Number(y),String(l),'circle')),N(.12,.16)
]);
const centreNow=[
  words(.5,.04,'Countryside'),room(.5,.14,.7,.08,'Shops'),line('road',[[0,.24],[1,.24]],'Main road'),room(.5,.33,.62,.07,'Shops'),
  words(.5,.48,'Housing'),line('road',[[.16,.38],[.16,.7],[.3,.76]]),box(.8,.6,.16,.14,'Park'),box(.22,.86,.12,.06,'School',{rotation:-6}),words(.6,.86,'Housing'),N(.9,.44)
];
const centrePlan=[
  line('road',[[.08,.3],[.2,.14],[.7,.14],[.82,.3],[.82,.78],[.7,.9],[.2,.9],[.08,.78],[.08,.3]],'Dual carriageway',{dashed:true}),
  room(.22,.3,.12,.1,'Bus station'),room(.38,.3,.18,.1,'Shopping centre'),room(.55,.3,.12,.1,'Car park'),words(.7,.3,'New\nhousing'),
  room(.45,.46,.56,.06,'Pedestrians only'),room(.45,.56,.56,.07,'Shops'),words(.28,.72,'Housing'),words(.54,.72,'New housing'),room(.7,.7,.1,.07,'Park'),
  box(.2,.955,.12,.05,'School'),words(.6,.96,'Housing'),N(.93,.5)
];
export const MAP_PRESETS:FigurePreset[]=[
  {id:'site',name:'Site with lettered buildings',about:'Buildings A–H, walkways, a visitor centre and a key',figure:quarry},
  {id:'works',name:'Building plan',about:'Rooms A–J, a courtyard, grey roads and trees',figure:works},
  {id:'dig',name:'Heritage site',about:'River, castle walls, trees, boards and “You are here”',figure:dig},
  {id:'recreation',name:'Recreation ground',about:'River, road, hall, trees, footpaths and letters',figure:recreation},
  {id:'park',name:'Park with gates',about:'Paths, a pond, gates and boxed letters',figure:park},
  {id:'gardens',name:'Gardens',about:'A lake, paths, named places, gates and letters',figure:gardens},
  {id:'castle',name:'Castle',about:'Walls, towers, gates, a river with bridges and paths',figure:castle},
  {id:'traffic',name:'Town roads',about:'Named roads with letters at junctions and shops',figure:traffic},
  {id:'cafe',name:'Café floor plan: before and after',about:'Rooms, counters, tables, doors and outdoor seating',figure:pair('Harbour Café','Before the redesign','Today',cafeBefore,cafeToday)},
  {id:'farm',name:'Farm: then and now',about:'Fields, a main road, a river, buildings and new uses',figure:pair('Oakfield Farm','1965','Today',farmThen,farmNow)},
  {id:'industry',name:'Industrial area: now and planned',about:'Hatched factories, housing, roundabouts and a key',figure:pair('Brookfield','Now','Planned development',industryNow,industryPlan)},
  {id:'airport',name:'Airport: now and after',about:'Terminal, numbered gates and boxed symbols',figure:pair('Northgate Airport','Now','After development',airportNow,airportAfter)},
  {id:'town-centre',name:'Town centre: now and planned',about:'Shops, housing, a ring road and new facilities',figure:pair('Marston town centre','Now','Planned development',centreNow,centrePlan)},
];
// Two separate maps from a before-and-after pair (the Designer places them on one page).
const split=(f:MapFigure):[MapFigure,MapFigure]=>[0,1].map(n=>({kind:'map',title:`${f.title} · ${f.panels?.[n]?.title ?? (n?'After':'Before')}`,showBorder:true,items:f.items.filter(i=>(i.panel??0)===n).map(({panel:_,...i})=>i)})) as [MapFigure,MapFigure];
export const MAP_COMPARISONS=MAP_PRESETS.filter(p=>(p.figure as MapFigure).panels?.length===2).map(p=>{const [now,after]=split(p.figure as MapFigure);return {id:p.id+'-pair',name:p.name,now,after};});

export const blankMap=():MapFigure=>map('New map',[N()]);
export const blankMapPair=():MapFigure=>pair('New map','Before','After',[N()],[N()]);
export const blankChart=():ChartFigure=>chart('bars','New chart',['Category A','Category B','Category C'],[s('Series 1',[10,18,14],0),s('Series 2',[14,12,21],1)]);
export function cloneFigure(f:Figure):Figure{return JSON.parse(JSON.stringify(f)) as Figure;}
export function makeMapItem(kind:MapItemKind,x:number,y:number,iconKey?:string):MapItem{
  const big=kind==='building'||kind==='zone'||kind==='room';
  if(kind==='key')return {id:crypto.randomUUID(),kind,x,y,w:.22,h:.12,label:'Key',entries:[{sym:'hatch',label:'Factory'},{sym:'path',label:'Footpath'}]};
  return {id:crypto.randomUUID(),kind,x,y,w:big?.16:kind==='tower'?.06:.08,h:big?.12:kind==='tower'?.09:.08,label:kind==='marker'?'A':kind==='icon'?'Place':'',icon:iconKey,...(kind==='icon'?{iconStyle:'boxed' as const}:{})};
}
/** Map position from a point on the 1000 × 720 canvas of a one-panel map. */
export function mapPointFromCanvas(x:number,y:number,width:number,height:number):Point{
  return {x:Math.max(0,Math.min(1,(x/width-0.04)/.92)),y:Math.max(0,Math.min(1,(y/height-88/720)/(570/720)))};
}
