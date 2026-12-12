// Render the explanatory figures and Graph API exports offline.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');

const root = __dirname;
const figures = [
  ['01_node_workflow', 'Main Workflow', ['code', 'agent', 'gate', 'support']],
  ['01_node_workflow_bilingual', 'Main Workflow', ['code', 'agent', 'gate', 'support']],
  ['02_multi_agent_workflow', 'Main Workflow / Clinical Subgraphs', ['code', 'agent', 'gate', 'record', 'support']],
  ['03_system_architecture', 'Activator System Architecture', ['code', 'gate', 'record']],
  ['user-workflows', '사용자 여정', ['code', 'agent', 'gate', 'support']],
  ['main-workflow', 'LangGraph / Main Workflow (xray=False)', [], true],
  ['main-workflow-xray', 'LangGraph / Multi-Agent Subgraphs (xray=True)', [], true],
];
const swissSources = {
  fig_3_1_main_node_graph: 'native/main-workflow',
  fig_3_2_plan_node_graph: 'native/main-workflow-xray',
  fig_3_3_plan_context: 'sources/plan-context',
  fig_3_4_main_multi_agent_xray: 'sources/02_multi_agent_workflow',
  fig_3_5_plan_planner: 'sources/plan-roles',
  fig_4_1_six_layer_architecture: 'swiss/sources/fig_4_1_six_layer_architecture',
};
for (const [name, source] of Object.entries(swissSources)) {
  const code = fs.readFileSync(path.join(root, source + '.mmd'), 'utf8')
    .replace(/^classDef .+$/gm, '').replace(/:::\w+/g, '').replaceAll('&nbsp;', ' ').replace(/<\/?p>/g, '');
  fs.writeFileSync(path.join(root, 'swiss/sources', name + '.mmd'), code.trimEnd() + '\n');
  figures.push([name, '', [], false, true]);
}
const keys = {
  code: ['#2584a0', '코드 처리'], agent: ['#8666bd', '에이전트'],
  gate: ['#c78a1c', '사용자 입력 및 승인'], support: ['#bd5c70', '지원 처리'],
  record: ['#73828a', '조회 및 저장'], future: ['#73828a', '후속 설계'],
};
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const write = (f, data) => fs.writeFileSync(path.join(root, f), data);
const mermaidFile = process.env.MERMAID_JS || require.resolve('mermaid/dist/mermaid.min.js');
const sources = figures.map(([name, , , native, swiss]) => read((swiss ? 'swiss/sources/' : native ? 'native/' : 'sources/') + name + '.mmd'));

function subsetFont(tmp) {
  const file = process.env.D2CODING_TTC || path.join(os.homedir(), 'Library/Fonts/D2Coding-Ver1.3.2-20180524.ttc');
  const sample = path.join(tmp, 'labels.txt');
  const ascii = Array.from({length: 95}, (_, i) => String.fromCharCode(i + 32)).join('');
  fs.writeFileSync(sample, [ascii, ...sources, ...Object.values(keys).map(k => k[1]), '고정 전이 조건부 전이'].join('\n'));
  return [0, 1].map((face) => {
    const target = path.join(tmp, face + '.woff');
    execFileSync('pyftsubset', [file, '--font-number=' + face, '--flavor=woff', '--text-file=' + sample, '--output-file=' + target]);
    return "@font-face{font-family:BAFigure;font-weight:" + (face ? 700 : 400) + ";src:url(data:font/woff;base64," + fs.readFileSync(target).toString('base64') + ") format('woff');}";
  }).join('');
}

async function render() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ba-render-'));
  let browser;
  try {
    const fonts = subsetFont(tmp);
    browser = await chromium.launch({executablePath: process.env.CHROME_PATH || undefined});
    const page = await browser.newPage({viewport: {width: 2000, height: 1400}, deviceScaleFactor: 1});
    await page.setContent('<style>' + fonts + 'body{margin:0;background:white}</style><main></main>');
    await page.addScriptTag({path: mermaidFile});
    await page.evaluate(async () => {
      await Promise.all([document.fonts.load('18px BAFigure'), document.fonts.load('bold 28px BAFigure')]);
    });
    const reports = [];
    for (const [i, [name, title, legend, native, swiss]] of figures.entries()) {
      const result = await page.evaluate(async ({code, title, legend, native, keys, fonts, i, swiss}) => {
        const host = document.querySelector('main');
        host.replaceChildren();
        mermaid.initialize({
          startOnLoad:false, htmlLabels:false, securityLevel:'strict', theme:'base', fontFamily:'BAFigure',
          flowchart:{htmlLabels:false, useMaxWidth:false, nodeSpacing:40, rankSpacing:48, padding:14, diagramPadding:18, wrappingWidth:330, subGraphTitleMargin:{top:8,bottom:16}, curve:'basis'},
          themeVariables:{fontFamily:'BAFigure', fontSize:'18px', background:'#fff', primaryColor:'#fff', primaryTextColor:'#111', primaryBorderColor:'#2584a0', lineColor:'#53666f', edgeLabelBackground:'#fff', clusterBkg:'#fafbfc', clusterBorder:'#d3dce1', tertiaryColor:'#fafbfc'}
        });
        if (swiss) mermaid.initialize({startOnLoad:false, htmlLabels:false, theme:'base',
          themeVariables:{fontFamily:'Helvetica Neue,Apple SD Gothic Neo,sans-serif',fontSize:'16px',primaryColor:'#fff',primaryBorderColor:'#222',primaryTextColor:'#111',lineColor:'#444',clusterBkg:'#f3f3f3',clusterBorder:'#777',edgeLabelBackground:'#fff'},
          flowchart:{htmlLabels:false,useMaxWidth:false,curve:'linear',nodeSpacing:35,rankSpacing:45,diagramPadding:20}});
        // Graph API adds HTML spacing and paragraph wrappers for HTML labels.
        const visualSource = native ? code.replaceAll('&nbsp;', ' ').replace(/<\/?p>/g, '') : code;
        host.innerHTML = (await mermaid.render('graph'+i, visualSource)).svg;
        const graph = host.querySelector('svg');
        const original = graph.viewBox.baseVal;
        const gw = Math.ceil(original.width), gh = Math.ceil(original.height);
        const items = native ? [['solid','고정 전이'], ['dashed','조건부 전이']] : legend.map(k => [k,keys[k][1]]);
        const width = Math.max(680, gw+64, 64+items.reduce((n, a) => n+60+18*a[1].length,0));
        const top = swiss ? 20 : 112;
        graph.style.maxWidth = 'none';
        graph.setAttribute('x', (width-gw)/2);
        graph.setAttribute('y', top);
        graph.setAttribute('width',gw);
        graph.setAttribute('height',gh);
        if (!swiss) graph.querySelectorAll('style').forEach(st => {
          st.textContent += ' #graph'+i+' text,#graph'+i+' tspan{font-family:BAFigure,D2Coding,monospace}';
        });
        const ns = 'http://www.w3.org/2000/svg';
        const element = (type, attrs, content) => {
          const el = document.createElementNS(ns,type);
          Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));
          if (content !== undefined) el.textContent=content;
          return el;
        };
        const height = top+gh+25;
        const outer = element('svg',{width,height,viewBox:'0 0 '+width+' '+height,role:'img','aria-labelledby':'figure-title'});
        outer.append(element('title',{id:'figure-title'},title),element('style',{},fonts),element('rect',{width,height,fill:'white'}));
        const label = (x,y,size,content,bold=false) => element('text',{x,y,'font-family':'BAFigure,D2Coding,monospace','font-size':size,'font-weight':bold?'700':'400',fill:'#111'},content);
        if (!swiss) outer.append(label(32,43,30,title,true));
        let left = 32;
        for (const [key, text] of items) {
          if (native) outer.append(element('path',{d:'M'+left+' 78h25',fill:'none',stroke:'#53666f','stroke-width':2,'stroke-dasharray':key==='dashed'?'4 4':'none'}));
          else outer.append(element('rect',{x:left,y:69,width:22,height:15,rx:3,fill:'#fff',stroke:keys[key][0],'stroke-width':2,'stroke-dasharray':['future','support'].includes(key)?'4 3':'none'}));
          outer.append(label(left+33,84,17,text));
          left += 60+18*text.length;
        }
        if (!swiss) outer.append(element('line',{x1:32,y1:102,x2:width-32,y2:102,stroke:'#d3dce1'}));
        outer.append(graph);
        host.replaceChildren(outer);
        const nodes = [...graph.querySelectorAll('g.node')];
        const box = (n) => n.getBoundingClientRect();
        const overlaps = [], overflow = [];
        nodes.forEach((node,j) => {
          const shape = node.querySelector('rect,polygon,ellipse,circle,path');
          const bounds = box(shape);
          for (const text of node.querySelectorAll('text')) {
            const b = box(text);
            if (b.left<bounds.left-1 || b.right>bounds.right+1 || b.top<bounds.top-1 || b.bottom>bounds.bottom+1) overflow.push(node.id);
          }
          for(const other of nodes.slice(j+1)) {
            const a=box(node), b=box(other);
            if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1) overlaps.push([node.id,other.id]);
          }
        });
        // Mermaid draws each self-loop with three segments sharing the cyclic-special prefix.
        const edgeIds = [...graph.querySelectorAll('path.flowchart-link')].map(p => p.getAttribute('data-id') || p.id);
        const edges = new Set(edgeIds.map(id => id.replace(/-cyclic-special-(1|mid|2)$/, '-self-loop'))).size;
        return {svg:new XMLSerializer().serializeToString(outer),width,height,nodes:nodes.length,edges,overflow,overlaps};
      },{code:sources[i],title,legend,native:!!native,keys,fonts,i,swiss:!!swiss});
      const svgPath = (swiss?'swiss/svg/':native?'native/':'svg/')+name+'.svg';
      const pngPath = (swiss?'swiss/png/':native?'native/':'png/')+name+'.png';
      const {svg,...checks} = result;
      if (checks.overflow.length || checks.overlaps.length) throw Error(name+' '+JSON.stringify(checks));
      if (native) {
        const graph = JSON.parse(read('native/'+name+'.json'));
        if (checks.nodes !== graph.nodes.length || checks.edges !== graph.edges.length) throw Error('Graph API mismatch: '+name+' '+JSON.stringify(checks)+' expected '+graph.nodes.length+'/'+graph.edges.length);
      }
      write(svgPath,svg+'\n');
      await page.setViewportSize({width:checks.width,height:checks.height});
      await page.locator('main > svg').screenshot({path:path.join(root,pngPath),animations:'disabled'});
      reports.push({file:svgPath,...checks});
      console.log(name,checks.width,checks.height,checks.nodes,checks.edges);
    }
    write('render-check.json', JSON.stringify(reports,null,2)+'\n');
  } finally {
    if (browser) await browser.close();
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
render().catch(e=>{console.error(e);process.exitCode=1;});
