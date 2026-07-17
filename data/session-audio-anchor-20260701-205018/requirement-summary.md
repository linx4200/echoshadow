# Audio Player 锚点功能需求摘要

## 当前已明确

- 在现有 audio player 增加“锚点”能力。
- 用户只能在音频暂停到某个位置时添加锚点，播放中不支持添加。
- 添加入口为播放器控制区的 **Add Anchor** 按钮；音频已加载且暂停时可用，播放中保持可见但禁用，tooltip 为“Pause to add an anchor”。
- 如果当前暂停位置已在已有 Anchor 的 0.1 秒范围内，**Add Anchor** 按钮禁用，并提示“Anchor already exists here”。
- 重复添加反馈使用播放器内轻量 inline status/toast，文案为“Anchor already exists here”，自动消失，不使用 alert 或 modal。
- 不设置锚点数量上限，锚点按时间排序存储和渲染。
- 点击播放器的“回到开始”时，如果当前播放位置之前有锚点，则回到最近的前置锚点。
- 如果当前播放位置正好等于某个锚点，点击 Back to Anchor 会跳转到该锚点之前的上一个锚点；如果不存在上一个锚点则回到 0 秒。
- 如果当前播放位置之前没有锚点，“回到开始”应回到音频 0 秒。
- 当前时间已经在 0 秒时，Back to Anchor 仍可点击，不提示错误，目标仍为 0 秒。
- 原“回到开始”按钮需要改名为 **Back to Anchor**，tooltip 为“Go to nearest anchor, or start if none”。
- Back to Anchor 跳转后保持原播放状态：播放中触发则继续播放，暂停中触发则保持暂停。
- 锚点在 waveform 上方的独立 anchor lane 中操作；红色引导线可以视觉延伸到 waveform 底部，但 waveform 主体点击仍用于定位播放。
- Anchor 标记使用 React 自绘，通过 `anchor.time / duration` 计算水平位置；不使用 WaveSurfer Regions plugin。
- 锚点只需要支持删除；点击 anchor lane 中的 Anchor 标记只打开轻量 popover，不改变播放位置，popover 显示锚点时间和 **Delete** 操作。
- 点击 popover 外部、播放继续、seek 到别的位置、或加载新音频时，关闭打开中的 Anchor popover。
- 本版不增加 Anchor 操作键盘快捷键。
- 本轮不新增 ADR；Anchor 相关决策保留在 `CONTEXT.md`、需求状态和需求摘要中。
- 锚点不需要持久化保存，下次打开音频不需要保留。
- 上传或加载新音频时，清空所有现有 Anchors，并关闭打开中的 Anchor popover。
- 同一时间点不允许重复添加多个锚点；新锚点与已有锚点相差小于 0.1 秒时视为重复，重复添加时需要给用户提示。

## 关键待确认

暂无。
