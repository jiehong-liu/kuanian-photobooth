// The client can only provide bounded scene hints. Text, face locations and
// identity descriptors are never copied into a prompt.
export const recipe = 'school-4.4';
const prefix = 'data:image/jpeg;base64,';
export function dimensions(src) {
  if (typeof src !== 'string' || !src.startsWith(prefix+'/9j/') || (src.length-prefix.length)%4) return null;
  try {
    const tail=atob(src.slice(-8));
    if (!tail.endsWith('\xff\xd9')) return null;
    const b=atob(src.slice(prefix.length,prefix.length+262144));
    const num=i=>b.charCodeAt(i)*256+b.charCodeAt(i+1);
    let p=2;
    while (p+9<=b.length) {
      if (b.charCodeAt(p++)!==255) return null;
      while (b.charCodeAt(p)===255) p++;
      const tag=b.charCodeAt(p++), len=num(p);
      if(len<2||p+len>b.length||tag===218||tag===217) return null;
      if([192,193,194].includes(tag)){
        if(len<11)return null;
        const h=num(p+3), w=num(p+5);
        return w>0&&h>0?{w,h}:null;
      }
      p+=len;
    }
  }catch{}
  return null;
}
export function frameHints({w,h},hints){
  return {shape:w/h<.9?'portrait':w/h<1.25?'square':'wide',
    dim:hints?.dim===true, close:hints?.close===true, soft:Math.max(w,h)<720};
}
// Only a decade and the scene description reach the provider. The date
// stamp is applied by the renderer, never drawn by the image model.
const decades=new Map([
  [195,'上世纪五十年代中国小学教室，砖墙、木格窗、朴素的棉袄，黑白银盐家庭照，细小颗粒'],
  [196,'上世纪六十年代中国小学教室，灰砖墙、木窗和长凳，素色棉衣，黑白胶片质感'],
  [197,'上世纪七十年代中国小学，冬日树影落在砖墙和木窗上，棉布外套，黑白胶片老照片'],
  [198,'上世纪八十年代中国小学教室，绿黑板、双人旧木课桌和搪瓷铅笔盒，针织毛衣，偏暖的早期彩色胶片'],
  [199,'上世纪九十年代中国小学教室，浅绿色墙裙、双人木课桌、窗边彩纸拉花，彩色针织毛衣，傻瓜相机直闪，略褪色的彩色胶片'],
  [200,'千禧年初中国小学，教室里浅绿色墙裙，身后是木纹双人课桌、彩色塑料铅笔盒和挂在窗边的彩纸拉花。穿带白色条纹的儿童运动校服外套，家用小数码相机轻微直闪'],
  [201,'二十一世纪第二个十年中国小学，明亮教室、蓝色单人课桌椅、墙上贴着彩色手工剪纸，彩色儿童运动外套，家用数码相机自然色彩']
]);
export function schoolBackdrop(stampYear){
  if(!Number.isInteger(stampYear))throw Error('请核对年代');
  const setting=decades.get(Math.floor(stampYear/10));
  if(!setting)throw Error('尚未设置该年代');
  return setting;
}
// Do not infer gender or a quality score. Face-specific requests always
// refer to the left and right of the original photo as displayed.
const changes=Object.freeze({
  scene:'重新搭建当时的小学实景，衣服和陈设都属于那个年代。让两人身后看得出是小学，不继承原照片的地点、灯光或现代物件。',
  age:'两个人都重新刻画为同龄幼童，尤其缩短鼻底到下巴的距离，脸颊圆润，笑起来没有成熟的嘴角深纹。保留各自的眼形和笑法。',
  'age-left':'重点重画原照画面左边的脸，左边孩子的鼻子更小、下巴更短，脸颊圆嘟嘟，右边也要保持同龄的童颜。',
  'age-right':'重点重画原照画面右边的脸，右边孩子的鼻子更小、下巴更短，脸颊圆嘟嘟，左边也要保持同龄的童颜。',
  glow:'像家长最喜欢的那张抓拍。双眼映着窗光，脸颊被柔光照亮，头发蓬松利落，表情自然有感染力。保持原有肤色、眼形和笑法。',
  match:'通过每人独有的眼形、眉毛走向、嘴角弧度和酒窝来表现相像。两人有差异，保持幼童的脸型比例。',
  pose:'' // Switch to E. Both styles use the same eyewear rule.
});
export const reasons=Object.freeze(Object.keys(changes));
const noGlasses='两个孩子都不戴眼镜。去掉原照中的眼镜或墨镜，眉眼周围干净无遮挡。自然还原各自的眉眼、视线和笑意。';
const hair='左右各自保持原照发型，原本扎丸子头或马尾的小朋友仍扎同样的发髻或马尾，保留额前碎发。两个人的发型不能互换。';
// E prioritizes the original gestures and gaze on a requested pose retake.
const poseFaces='给这张照片里的两个人一起开超可爱的宝宝滤镜，变成两个四岁半的幼儿园小宝宝！把两个人的整张脸都换成自己四岁半时的幼童脸，男孩女孩都要脸颊肉嘟嘟，额头饱满，鼻子小巧，下巴短圆。笑眼弯弯、眼神清澈，天真俏皮、特别讨喜。保留真实原肤色和自然光感，像爸妈最喜欢的童年抓拍。';
const poseInteraction='参考各自眉眼、酒窝和笑法，两个宝宝长相不同。保留原来各自的性别、左右位置、帽子、围巾和视线，手势与原图完全相同，手没入镜就不画手。';
// D is the default for the first shot and all other adjustments.
const redrawFaces=[
  '请创作一张真实的儿童摄影作品，主角是两个五岁左右、幼儿园大班的小朋友。两张脸必须重新画，都是一眼就能认出的幼童脸，额头圆，鼻子小，面中短，苹果肌饱满，下巴短圆，笑起来有奶膘。',
  '两个小朋友分别像参考照中左、右两个人小时候。只借鉴各自的眼形、眉形和嘴角弧度。两个孩子长得不同，都特别可爱讨喜，清亮有神，像家里拍得最好看的一张童年照片。自然光，原肤色，素颜。'
].join('');
const redrawInteraction='逐人沿用原照的帽子、围巾。保留左右位置、脸朝向、视线、表情和原有手势。';
// H edits the first school portrait. It must never be sent with an adult reference.
export const refinesSchoolPhoto=(scene,reason)=>scene==='school'&&reason==='age';
const refineFaces='把照片里的两个孩子再变小三岁，变成两个可爱的三岁幼儿园小宝宝。只让两人的脸和头发退回更小的时候，画面里左右两张脸都要明显变小。头圆额头饱满，双眼位置偏低，鼻梁很低，鼻头小而圆，胖嘟嘟的奶膘，短小圆润的下巴，小嘴，露齿时只有一排小小的乳牙。眼睛明亮干净，笑得天真自然，皮肤细腻透亮。保留每个孩子独特的眼形、笑意、原肤色和发型，发际线低、胎发柔软浓密。两个孩子都不戴眼镜。保持两个人原本的姿势、手势、视线、衣服、教室背景、光线和构图不变，像同一张真实家庭老照片。横版3:2，完整头顶，无文字。';
export function portraitPrompt(scene,frame={},reason=''){
  const original=scene==='same', school=scene==='school';
  if(reason&&!reasons.includes(reason))throw Error('未知的重拍原因');
  if(refinesSchoolPhoto(scene,reason))return refineFaces;
  const redraw=reason!=='pose';
  const focus=reason?changes[reason]:'';
  const people=(redraw?redrawFaces+focus+redrawInteraction:poseFaces+poseInteraction)+noGlasses+hair;
  if (school) return [
    people,
    (redraw?'新年联欢会的空教室，':'原背景换成布置了迎新彩纸的教室，')+schoolBackdrop(frame.stampYear)+(frame.stampYear<1980?'。两人穿当年的儿童款棉衣，保留原衣服的明暗差别，整张照片均为黑白。':'。两人衣服用原图各自的颜色，换成上述年代的儿童款。'),
    frame.shape==='portrait'?'向左右展开教室，保持两张脸的高低差。':'',
    frame.close?'保留双人近景，头顶完整。':'双人胸像。',
    frame.dim?'参考照较暗，轻提面部曝光。':'',
    frame.soft?'保留自然的柔焦，别补痣或饰物。':'',
    redraw?'画面仅这两个小朋友，儿童冬装，头部完整，横版3:2抓拍，无字无日期。':'只有两个小宝宝，儿童冬装，头部完整，横版3:2写实照片，无字无日期。'
  ].join('');
  return [
    people,'画面只有这两个小朋友，衣服配色对应原来的人。',
    original?'沿用同一机位、原背景、季节和光源，维持两张脸的相对位置和高度差。':'两人半身照，场景为'+scene+'。',
    frame.shape==='portrait'||frame.shape==='square'?'原图较窄，只向左右自然延展背景，保留头顶与原来的动作，不补身体下方或手。':'保持原来的取景距离，留全两人的头顶和下巴。',
    frame.close?'这是近景，两人脸的中心位置不动，头顶贴边时稍向上补背景。':'',
    frame.dim?'保留现场的暗部和灯光颜色，仅轻提面部亮度，别变成白天。':'',
    frame.soft?'柔和自然，模糊的地方不添加痣、牙缝或配饰。':'',
    '单张横版3:2，真实抓拍，轻微胶片颗粒，不拼图，不加文字和日期。'
  ].join('');
}
