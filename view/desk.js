// Offline reader. Only the sample can display the two recorded retrievals.
// Imported JSON is treated as untrusted plain data and never put in storage.
const byId = id => document.getElementById(id);
const esc = text => String(text).replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);
const put = (id, words) => { byId(id).textContent = words; };
const html = (id, content) => { byId(id).innerHTML = content; };
let zh = /^zh/i.test(navigator.language);
const t = (en,cn) => zh ? cn : en;
let packet = sample, which = 'departure', slice = 'full', answers = {}, selected = '';
const shared = () => packet === sample;
const ordinal = i => String(i+1).padStart(2,'0');
const press = v => ' aria-pressed="' + Boolean(v) + '"';
const captions = () => ({
  departure: t('Departure','出发时间'), bicycles: t('Bicycles','自行车'),
  bell: t('Two bells','两次鸣钟'), flag:t('Flag color','旗帜颜色'),
  ticket: t('Paper ticket','纸质船票'), kayak:t('Kayak','皮划艇')
});
const titles = {
  departure:'渡轮在 06:40 离港。', bicycles:'船上共载有 12 辆自行车。', bell:'船钟响了两次。',
  flag:'船尾悬挂着一面红旗。', ticket:'第一名乘客手持纸质船票。', kayak:'一艘皮划艇从渡轮后方驶过。'
};
const heads = () => ({
  short:t('Below threshold','来源不足'),ask:t('Ask first','需要追问'),meets:t('Meets rule','达到门槛'),
  disputed:t('Conflicting reports','有反证'),unresolved:t('Unresolved','线索中断')
});
const problem = item => ({
  cycle:t('Circular credit','循环引用'), unattributed:t('No credit','未署来源'),
  'missing reference':t('Missing link','引用缺失')
})[item];
const groups = () => ({
  pier:t('Pier camera','码头相机'),counter:t('Gate tally','登船口计数'),hill:t('Hill observer','山上观察员'),
  deck:t('Deckhand','甲板水手'),studio:t('Radio crew','电台录音'),dock:t('Dockworker','码头工人'),
  rower:t('Rower','划船者')
});
const explanations = {
  departure:['A full frame and its crop share one shutter click. Follow the last outlet back through the chain.',
    '整图和裁剪图都来自同一次快门。点选最后一家媒体，可以一路追溯到原图。'],
  bicycles:['The gate, the deck and the hill each supply a count. The same six outlets now reach three groups.',
    '登船口、甲板和山上各有一人计数。同样六家媒体，这次有三组来源。'],
  bell:['Radio replays add no new group. Try the two possible credits and see when the desk can stop asking.',
    '电台重播不会增加新来源。试选两种可能的署名，看看什么时候可以停止追问。'],
  flag:['Two groups say red. The deckhand says blue. One explicit objection blocks clearance under this rule.',
    '两组来源说是红色，甲板水手却说是蓝色。按编辑部规则，只要有反证就不能直接通过。'],
  ticket:['Two outlets credit each other. A third repeats the loop. The fourth gives no source.',
    '两家媒体相互引用，第三家引用了这个循环，第四家没有注明出处。'],
  kayak:['Two credits move together. Swapping the names cannot erase either vantage point, so no call is needed.',
    '两个署名必须一起交换。无论谁在水面、谁在山上，两个观察点始终都在，无需追问。']
};
const sourceName = key => shared() && zh ? ({
  camera:'码头相机原图',crop:'同一张码头照片的裁剪图',gate:'登船口工作人员的统计',deck:'甲板水手的笔记',
  hill:'山上观察员的记录',mic:'电台原始录音',miccopy:'电台录音的重播',dock:'码头工人的回忆',rower:'划船者亲眼所见'
})[key] : packet.origins[key][1];
function question(q) {
  if (shared() && zh) return ({
    credit:['Dock Radio 的声音来自哪里？','电台重播','现场的码头工人'],
    tape:['Evening Post 的钟声消息来自哪里？','电台重播','甲板水手的笔记'],
    cropper:['Buoy Weekly 用了哪张照片？','原图','局部裁剪'],
    byline:['谁在水上？','Evening Post','Ferry Review']
  })[q];
  return packet.questions[q];
}
const outlet = id => packet.reports.find(r => r.id === id)?.name ?? id;
const shortName = id => id === 'index' ? t('Desk index','编辑部索引') : outlet(id);
function renderMast() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  byId('zh').setAttribute('aria-pressed',String(zh));
  byId('en').setAttribute('aria-pressed',String(!zh));
  put('folio',t('The source desk   /   Issue 01','来源核查台   /   第 01 期'));
  html('title',shared() ? t('Six bylines, <em>one camera.</em>','六篇报道，<em>一台相机。</em>') : esc(packet.title));
  put('deck',shared() ? t('How many sources do six stories really have? Switch claims to follow the reporting on one fictional ferry crossing.',
    '六篇报道到底有几个来源？切换说法，看看这趟虚构渡轮的消息最初来自哪里。') : packet.scope);
  put('load',t('Open local JSON','打开本地 JSON'));
  byId('sample').hidden = shared();
  put('sample',t('Restore sample','恢复示例'));
  put('foot',t('Local only. Groups reflect editorial assumptions. A verified receipt cannot establish whether a story is true.',
    '仅在本机运行。来源分组取决于编辑判断。核验收据无法证明报道属实。'));
  html('slices',shared() ? '<span>'+t('Retrieved records','已检索记录')+'</span>' +
    ['partial','full'].map(k => '<button class="seg" data-slice="'+k+'"'+press(k===slice)+'>'+
      (k==='partial' ? t('3 of 7','3 / 7 条') : t('All 7','全部 7 条')) +'</button>').join('') :
    '<span class="accent">'+t('Local input · no receipt','本地输入 · 没有核验收据')+'</span>');
}
function renderProof() {
  put('proofTitle',shared() ? t('Inspect recorded Knolo evidence','查看 Knolo 检索凭据') :
    t('About this local input','关于本地资料'));
  if (!shared()) {
    put('proof',t('This file stays in this tab. The sample receipts do not cover your data. Reload to clear it.',
      '此文件只在当前页面使用。示例收据不适用于你的数据。刷新即可清除。'));
    return;
  }
  const {records,verify,cite} = proof[slice];
  const intro = t('These are saved CLI outputs for the selected retrieval. The browser illustrates the decisions offline. Run npm run verify in the repository for an independent replay.',
    '下方为当时检索保存的命令行输出。此页面离线演示判断过程。要独立重新核验，请在项目目录运行 npm run verify。');
  html('proof','<p>'+intro+'</p><h3>'+t('Objects returned','返回的记录')+'</h3><pre>'+
    esc(records.map(r => shortName(r.id)+'   '+r.objectId).join('\n'))+'</pre>' +
    [['verify',verify],['cite',cite]].map(([key, data]) =>
      '<h3>knolo receipt '+key+'</h3><pre>'+esc(JSON.stringify(data,null,2))+'</pre>').join(''));
}
function hold() {
  byId('claims').innerHTML = '';
  put('rule',t('A complete roster is required before evaluating any claim.','必须获得完整清单，才能逐条判断。'));
  put('desk',t('Awaiting sources','等待补充资料'));
  for (const id of ['ask','legend','map','detail']) html(id,'');
  html('headline','<div class="hold"><div class="small">'+t('Verified query · 3 records','检索核验通过 · 3 条记录')+
    '</div><h2>'+t('Stop here. The desk index is missing.','暂不判断。缺少编辑部索引。')+'</h2><p>'+
    t('The receipt checks out. These are the only reports returned. We cannot check for omissions or opposing accounts until we have the roster.',
    '收据核验通过，但本次只返回了以下报道。没有完整清单，就无法排除遗漏或反证。')+'</p><ul>'+
    proof.partial.records.map(r=>'<li>'+esc(shortName(r.id))+' &nbsp; <code>'+r.objectId.slice(0,17)+'…</code></li>').join('')+
    '</ul><button class="btn" data-slice="full">'+t('Retrieve all 7','查看全部 7 条')+' →</button></div>');
}
function renderQuestion(info) {
  let content = '';
  if (Object.keys(answers).length) {
    content += '<div class="across"><div class="note">'+ t('Assumed answers','假设回答')+' · '+
      entries(answers).map(([q,v])=>esc(question(q)[v+1])).join(' / ')+'</div>'+
      '<button class="under" id="restart">'+t('Reset','重置')+'</button></div>';
  }
  if (info.plan.question) {
    const [prompt,a,b] = question(info.plan.question);
    content += '<div class="question">'+esc(prompt)+'</div><div class="note">'+
      t('Try a reply. Maximum calls remaining under this plan','试选一个回答。此方案最多还需追问')+
      ' · '+ info.plan.cost + '</div><div class="answers">'+
      [a,b].map((s,i)=>'<button class="btn" data-reply="'+i+'">'+esc(s)+'</button>').join('')+'</div>';
  } else if (entries(answers).length) {
    content += '<p>'+ t('The decision holds for every remaining possibility.','无论其余问题如何回答，结论都相同。')+'</p>';
  }
  html('ask',content);
}
let drawing = [];
function wires() {
  const svg = byId('wires');
  if (!svg) return;
  const root = svg.getBoundingClientRect();
  svg.replaceChildren();
  for (const [link,group] of drawing) {
    const row = byId('out-'+link.path[0]).getBoundingClientRect();
    const end = byId('group-'+group).getBoundingClientRect();
    const x1 = row.right-root.left, x2 = end.left-root.left;
    const y1 = row.top+row.height/2-root.top, y2=end.top+end.height/2-root.top;
    const mid = (x1+x2)*0.5;
    const focus = selected === link.path[0];
    const path = document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d','M'+x1+','+y1+' C'+mid+','+y1+' '+mid+','+y2+' '+x2+','+y2);
    path.setAttribute('fill','none');
    path.setAttribute('stroke',focus ? '#b43d21' : link.issue ? '#837346' : link.stance==='-' ? '#b43d21' : '#437e70');
    path.setAttribute('stroke-width',focus ? '3' : '1.5');
    path.setAttribute('opacity',focus ? '1' : '0.68');
    if (link.issue || link.stance === '-') path.setAttribute('stroke-dasharray','5 4');
    svg.append(path);
  }
}
const boardSize = new ResizeObserver(wires);
function showMap(world) {
  const rows = world.paths;
  if (!rows.length) {
    html('map','<p>'+t('No outlet covers this claim.','没有媒体报道这一项。')+'</p>');
    html('detail','');
    return;
  }
  const row = rows.find(r=>r.path[0] === selected) ?? rows[0];
  selected = row.path[0];
  const dest = [];
  drawing = rows.map(r=>{
    let i = dest.findIndex(x=>x.stance===r.stance && x.group===r.group && x.issue===r.issue);
    if (i === -1) i = dest.push(r)-1;
    return [r,i];
  });
  const left = rows.map(r => {
    const id = r.path[0], label = packet.reports.findIndex(rep => rep.id === id);
    return '<button class="outlet" id="out-'+id+'" data-pick="'+id+'"'+press(id===selected)+'>'+
      '<span class="letter">'+(shared()?id:ordinal(label))+'</span><span>'+esc(outlet(id))+'</span></button>';
  }).join('');
  const right = dest.map((x,i)=>{
    const label = x.issue ? problem(x.issue) : shared() ? groups()[x.group] : x.group;
    const c = x.issue ? 'unknown' : x.stance==='-' ? 'neg' : 'pos';
    return '<div id="group-'+i+'" class="origin '+c+'"><b>'+(x.issue?'?':x.stance)+
      '</b><span>'+esc(label)+'</span></div>';
  }).join('');
  html('map','<div class="board" id="board"><svg class="wires" id="wires" aria-hidden="true"></svg>'+
    '<div class="rList">'+left+'</div><div></div><div class="gList">'+right+'</div></div>');
  boardSize.observe(byId('board'));
  wires();
  const report = packet.reports.find(r => r.id === selected);
  const receipt = shared() ? proof.full.records.find(r => r.id === selected) : null;
  const route = row.path.map(outlet).concat(row.issue ? problem(row.issue) : sourceName(row.source));
  const assumption = entries(world.choices).filter(([k])=>!Object.hasOwn(answers,k))
    .map(([k,v])=>question(k)[v+1]);
  html('detail','<div class="note">'+
    (assumption.length ? t('Illustrated possibility','图中假设')+' · '+esc(assumption.join(' / '))+' · '+
      t('No answer inferred.','不会写入判断。') : t('Select an outlet to inspect its path.','点选媒体查看引用路径。'))+
    '</div><p class="route">'+esc(route.join(' → '))+'</p><blockquote>'+esc(report.text)+'</blockquote>'+
    (receipt ? '<code>'+t('Original record','原文记录')+' · '+receipt.objectId+'</code>' : ''));
}
let info;
function display() {
  boardSize.disconnect();
  renderMast();
  renderProof();
  if (slice==='partial') {
    info = null;
    hold();
    return;
  }
  info = analyze(packet,which,answers);
  put('desk',t('Select a claim','选择一条说法'));
  html('claims',keys(packet.claims).map((key,i)=>'<button data-claim="'+key+'"'+press(key===which)+'><i>'+
    ordinal(i)+'</i><span>'+esc(shared()?captions()[key]:key)+'</span></button>').join(''));
  put('rule',t('Desk rule · At least '+packet.threshold+' supporting groups, all credits resolved and no opposition.',
    '判断规则 · 至少有 '+packet.threshold+' 组支持来源，所有引用可追溯，且没有反证。'));
  const heading = zh && shared() ? titles[which] : packet.claims[which];
  const explanation = shared() ? t(...explanations[which]) : packet.policy;
  html('headline','<div class="across"><h2>'+esc(heading)+'</h2><span class="status '+info.verdict+'">'+
    heads()[info.verdict]+'</span></div><p>'+esc(explanation)+'</p>');
  renderQuestion(info);
  const count = info.counts.join(t(' or ',' / '));
  const opposed = Math.max(...info.examples.map(x=>x.oppose.length));
  html('legend','<span><strong>'+info.reports+'</strong> '+t('reports','篇报道')+'</span><span><strong>'+
    count+'</strong> '+t('supporting group'+(count==='1'?'':'s'),'组支持来源')+
    (opposed?' · <span class="accent">'+t('opposition','存在反证')+'</span>':'')+'</span>');
  showMap(info.examples[0]);
}
function reset(key) {
  which = key;
  selected = shared() && key==='departure' ? 'f' : '';
  answers = {};
  slice = 'full';
  display();
}
function install(data) {
  const clean = validate(data);
  packet = clean;
  byId('error').hidden = true;
  byId('evidence').open = false;
  reset(keys(packet.claims)[0]);
}
document.addEventListener('click',e=>{
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (b.id==='zh' || b.id==='en') { zh = b.id==='zh'; display(); }
  else if (b.id==='sample') install(sample);
  else if (b.id==='load') byId('input').click();
  else if (d.claim) {
    reset(d.claim);
    byId('claims').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  } else if (d.pick) {
    selected=d.pick;
    const top = byId('map').scrollTop;
    boardSize.disconnect();
    showMap(info.examples[0]);
    byId('map').scrollTop=top;
    byId('out-'+selected).focus({preventScroll:true});
  } else if (d.slice) {
    slice = d.slice;
    answers = {};
    display();
    byId('slices').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  } else if (d.reply !== undefined) {
    answers[info.plan.question] = Number(d.reply);
    display();
    const target = byId('ask').querySelector('.btn') ?? byId('restart');
    target?.focus({preventScroll:true});
  } else if (b.id==='restart') reset(which);
});
byId('input').addEventListener('change',async event=>{
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size>1000000) throw Error(t('File must be under 1 MB.','文件需小于 1 MB。'));
    install(JSON.parse((await file.text()).replace(/^\uFEFF/,'')));
  } catch (error) {
    byId('error').hidden = false;
    put('error',t('Cannot open that file. ','无法导入该文件。')+error.message);
  }
});
reset('departure');
