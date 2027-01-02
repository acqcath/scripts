from playwright.sync_api import sync_playwright
I=lambda d,s=22,w=1.75:f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round">{d}</svg>'
menu=I('<path d="M4 9h16M4 15h10"/>');new=I('<path d="M12 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5V12"/><path d="M18.4 3.6a1.9 1.9 0 0 1 2.7 2.7L13 14.4l-3.6.9.9-3.6z"/>')
plus=I('<path d="M12 5v14M5 12h14"/>');mic=I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>');wave=I('<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3"/>',20,2);dots=I('<circle cx="5" cy="12" r=".6"/><circle cx="12" cy="12" r=".6"/><circle cx="19" cy="12" r=".6"/>',22,2.4)
back=I('<path d="M15 5l-7 7 7 7"/>',22,2);search=I('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>');copy=I('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5.5 15A1.5 1.5 0 0 1 4 13.5v-8A1.5 1.5 0 0 1 5.5 4h8A1.5 1.5 0 0 1 15 5.5"/>',18);spk=I('<path d="M4 10v4h3.5L12 18V6L7.5 10zM16 9a4 4 0 0 1 0 6"/>',18);redo=I('<path d="M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5"/>',18);up=I('<path d="M7 11l4-7a2 2 0 0 1 2 2v4h5a2 2 0 0 1 2 2.3l-1 6A2 2 0 0 1 17 20H7zM7 11H4v9h3"/>',18)
mark=lambda s,c:f'<svg width="{s}" height="{s}" viewBox="40 40 96 96"><mask id="k{s}"><rect x="40" y="40" width="96" height="96" fill="#fff"/><path d="M99 99L140 140" stroke="#000" stroke-width="25" stroke-linecap="round"/></mask><g fill="none" stroke="{c}" stroke-width="11"><circle cx="88" cy="88" r="40.5" mask="url(#k{s})"/><path d="M104 104L127 127" stroke-linecap="round"/></g></svg>'
bar='<div class=sb><b>9:41</b></div>';home='<div class=hi></div>'
ans='<p><b>Spaced practice wins.</b> Short sessions spread over days beat one long one for almost anything you have to remember.</p><ul><li><b>Why:</b> each time you almost forget and pull it back, the memory gets stronger.</li><li><b>How:</b> 20 minutes today, again in 2 days, then in a week.</li></ul><p>Start with the topic you got wrong last time.</p>'
acts=f'<div class=acts>{copy}{spk}{up}{redo}</div>'
def box(one,ph='Ask anything',cls=''):
  if one:return f'<div class="box one {cls}"><i class=ib>{plus}</i><span class=ph>{ph}</span><i class=ib>{mic}</i><i class=go>{wave}</i></div>'
  return f'<div class="box two {cls}"><span class=ph>{ph}</span><div class=row><i class=ib>{plus}</i><em>Qwen</em><s></s><i class=ib>{mic}</i><i class=go>{wave}</i></div></div>'
rec=[('Spacing vs cramming','2:14 PM'),('Lab write-up: cooling water','11:02 AM'),('PowerShell wifi check','Yesterday'),('Which monitor arm','Thursday'),('Reflection on attention lab','Dec 30')]
A_home=f'{bar}<div class=top><i>{menu}</i><s></s><i>{new}</i></div><div class=mid>{mark(54,"#ececee")}<h1>Afternoon, Alex</h1></div>{box(0,"Ask Qwen")}{home}'
A_chat=f'{bar}<div class=top><i>{menu}</i><s></s><i>{new}</i></div><div class=talk><div class=me>is it better to study a bit every day or cram?</div>{ans}{acts}</div>{box(0,"Reply")}{home}'
B_home=f'{bar}<div class=top><s></s><i class=gl>{search}</i><i class=av>A</i></div><h1 class=big>Good afternoon</h1><h3>Pick up where you left off</h3><div class=list>'+''.join(f'<div class=it><span>{a}</span><small>{b}</small></div>' for a,b in rec)+f'</div>{box(1)}{home}'
B_chat=f'{bar}<div class=top><i class=gl>{back}</i><strong>Spacing vs cramming</strong><i class=gl>{dots}</i></div><div class=talk><div class=me>is it better to study a bit every day or cram?</div>{ans}{acts}</div>{box(1,"Reply")}{home}'
C_home=f'<div class=glow></div>{bar}<div class=top><i class=gl>{menu}</i><s></s><i class=gl>{new}</i></div><div class="mid l"><h1>What are we<br>working on?</h1></div>{box(1,"Ask Qwen","glass")}{home}'
C_chat=f'<div class="glow low"></div>{bar}<div class=top><i class=gl>{menu}</i><s></s><i class=gl>{new}</i></div><div class=talk><div class="me g">is it better to study a bit every day or cram?</div>{ans}{acts}</div>{box(1,"Reply","glass")}{home}'
CSS='''*{box-sizing:border-box;margin:0}body{width:393px;height:852px;background:#0f0f11;color:#ededf0;font:17px/1.47 Inter,system-ui;letter-spacing:-.012em;position:relative;overflow:hidden;-webkit-font-smoothing:antialiased}svg{display:block}i{font-style:normal}s{flex:1}
.sb{height:54px;padding:18px 0 0 46px;font-size:16px;position:relative}.hi{position:absolute;bottom:8px;left:129px;width:135px;height:5px;border-radius:3px;background:#ededf0}
.top{display:flex;align-items:center;gap:10px;padding:4px 14px;height:52px;position:relative}.top i{width:44px;height:44px;display:grid;place-items:center;color:#cfcfd6}.top strong{flex:1;text-align:center;font-size:16px;font-weight:600}
.gl{border-radius:50%;background:linear-gradient(#ffffff1c,#ffffff0d);box-shadow:inset 0 .5px 0 #ffffff40,inset 0 0 0 .5px #ffffff1a,0 6px 18px #0006}.av{border-radius:50%;background:#3a3a44;font-weight:600;font-size:16px!important;color:#fff!important}
.mid{position:absolute;left:0;right:0;top:300px;display:grid;justify-items:center;gap:20px}.mid h1{font-size:28px;font-weight:600;letter-spacing:-.025em}.mid.l{justify-items:start;padding:0 26px;top:270px}.mid.l h1{font-size:38px;line-height:1.1;font-weight:650;letter-spacing:-.035em}
.big{font-size:34px;font-weight:700;letter-spacing:-.03em;padding:14px 22px 0}h3{font-size:15px;font-weight:500;color:#8d8d97;padding:22px 22px 6px}.it{display:flex;align-items:center;gap:12px;margin:0 22px;height:58px;border-bottom:.5px solid #26262b}.it:last-child{border:0}.it span{flex:1;white-space:nowrap}.it small{font-size:14px;color:#7c7c86}
.box{position:absolute;left:12px;right:12px;bottom:28px;background:#1d1d21}.two{border-radius:28px;padding:16px 10px 9px 18px}.two .row{display:flex;align-items:center;margin-top:12px;margin-left:-10px;gap:2px}.two em{font-style:normal;font-size:15px;color:#9a9aa4}.ph{color:#85858f}.ib{width:40px;height:40px;display:grid;place-items:center;color:#c4c4cc}.go{width:38px;height:38px;border-radius:50%;background:#f2f2f5;color:#111;display:grid;place-items:center}
.one{display:flex;align-items:center;height:56px;border-radius:28px;padding:0 9px 0 7px;gap:2px}.one .ph{flex:1}.glass{background:linear-gradient(#ffffff20,#ffffff10);backdrop-filter:blur(24px) saturate(1.5);box-shadow:inset 0 .5px 0 #ffffff55,inset 0 0 0 .5px #ffffff1f,0 10px 30px #0007}
.talk{padding:14px 20px}.me{margin:0 0 24px auto;width:fit-content;max-width:86%;background:#26262b;border-radius:22px;padding:10px 16px;line-height:1.35}.me.g{background:#ffffff17;box-shadow:inset 0 0 0 .5px #ffffff14}.talk p{margin:0 0 14px}.talk ul{padding-left:20px;margin:0 0 14px}.talk li{margin-bottom:8px;padding-left:2px}.talk li::marker{color:#74747e}.acts{display:flex;gap:22px;color:#7c7c86;padding-top:4px}
.glow{position:absolute;inset:0;background:radial-gradient(420px 320px at 78% 88%,#4653c855,transparent 70%),radial-gradient(380px 300px at 10% 70%,#1f7f8a3d,transparent 70%)}.glow.low{opacity:.5}'''
pages=dict(A1=A_home,A2=A_chat,B1=B_home,B2=B_chat,C1=C_home,C2=C_chat)
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page(viewport={'width':393,'height':852},device_scale_factor=2)
  for k,h in pages.items():g.set_content(f'<meta charset=utf-8><style>{CSS}</style>{h}');g.wait_for_timeout(150);g.screenshot(path=f'dir-{k}.png')
  b.close()
from PIL import Image,ImageDraw,ImageFont
import glob
fo=[x for x in glob.glob('/usr/share/fonts/**/*Bold*.ttf',recursive=True) if 'Sans' in x and 'Oblique' not in x and 'Italic' not in x][0];f=lambda s:ImageFont.truetype(fo,s)
w,h=440,954;r=54;W=Image.new('RGB',(6*w+2*16*3//2+2*90+2*50+48,h+190),'#43434a');d=ImageDraw.Draw(W);x=50
m=Image.new('L',(w*2,h*2),0);ImageDraw.Draw(m).rounded_rectangle((0,0,w*2,h*2),r*2,fill=255);m=m.resize((w,h))
for n,k in (('1  CALM','A'),('2  HOME  (my pick)','B'),('3  GLASS','C')):
  d.text((x+8,40),n,font=f(58),fill='#fff')
  for i in '12':W.paste(Image.open(f'dir-{k}{i}.png').convert('RGB').resize((w,h)),(x,140),m);x+=w+16
  x+=74
W=W.crop((0,0,x-74-16+50,W.height));W.save('Chat app directions.png');print(W.size)
