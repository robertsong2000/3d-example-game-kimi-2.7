# 3D 跳一跳

一个 3D 版"跳一跳"小游戏：按住蓄力、松开起跳，跳到下一个平台得分。纯 Three.js 实现，无构建步骤。

## 运行

需要通过本地 HTTP 服务打开（ES Module 限制，不能直接双击 html）：

```bash
cd 3d-example-game-kimi-2.7
python3 -m http.server 8763
# 打开 http://127.0.0.1:8763/
```

## 玩法

- **按住** 鼠标 / 触屏 / 空格键：蓄力（小人会压扁，底部有力度条）
- **松开**：起跳，跳跃距离与蓄力时间成正比
- 落到下一个平台 **+1 分**，正中圆心 **+2 分**
- 跳过头或没跳到：掉落，游戏结束，可点"再来一局"或按空格重开
- 最高分会保存在 localStorage

## 技术要点

- `lib/three.module.js`：Three.js r160，本地化，离线可玩
- `src/main.js`：全部游戏逻辑（场景 / 输入 / 跳跃物理 / 落点判定 / 相机跟随）
- `assets/audio/`：音效来自 Kenney CC0 素材库（跳跃 / 落地 / 奖励 / 掉落 / 结算）
- BGM 为 WebAudio 程序化生成的五声音阶循环，无音频文件
- 调参入口：`src/main.js` 顶部的 `CFG` 常量（跳跃距离、蓄力时长、判定容差等）

## 自动化冒烟测试

无头浏览器验证核心循环（不依赖 rAF，手动步进逻辑帧）：

```bash
# 应输出 <title>RESULT score=2 state=idle</title>（跳中心得 2 分）
chrome --headless=new --virtual-time-budget=8000 --dump-dom "http://127.0.0.1:8763/?testjump=1" | grep '<title>'

# 应输出 <title>RESULT score=0 state=over</title>（蓄满力跳过头掉落）
chrome --headless=new --virtual-time-budget=8000 --dump-dom "http://127.0.0.1:8763/?testfall=1" | grep '<title>'
```
