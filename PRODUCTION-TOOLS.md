# 布布 AI 数字人 · 制作工具 / Bubu AI Avatar · Production tools

**开始制作前**，请确认你的 Windows 电脑有[能在本机运行 H3 的显卡](SYSTEM-REQUIREMENTS.md)。接好本机 ComfyUI 后，H3 直接在本机生成数字人画面，无需付费云视频 API，也不消耗云视频生成 Token。自选的 AI 写稿或编排服务可能另行收费。

**Before rendering**, check that your Windows PC has [a GPU that can run H3 locally](SYSTEM-REQUIREMENTS.md#english). H3 runs through your local ComfyUI installation without a paid cloud video API or cloud video generation tokens. Optional AI writing and planning services may charge separately.

| 入口 / Location | 使用方式 / How it works |
| --- | --- |
| 定妆背景 / Reference background | 复用已验收照片，或保留原照片中的人，搭配[内置机位](SYSTEM-REQUIREMENTS.md#backdrops)或自备背景。麦克风按定妆照估算位置，不跟踪视频。 / Reuse an approved portrait or combine the original person with a [built-in scene](SYSTEM-REQUIREMENTS.md#backdrops-en) or an uploaded image. Mic placement is estimated once, not tracked in video. |
| 人物定妆 → 数字人库 / Presenters | 先验收定妆照、确认授权，再按人物和造型命名；可附带音色与动作参考。同一人可留多组。换造型需要重新确认授权；不会替换已采用的音轨和视频。 / Save approved looks with optional voice and motion. Switching requires fresh consent; review previously adopted tracks and clips separately. |
| 项目标题 → 打包完整项目 / Export package | 在项目库导入 .avstudio 创建新项目。包括素材、草稿、课件、可用的已选口播与最近成片；不包含全部历史、模型或软件环境。上限 12 GiB，带素材的包未加密，勿公开上传；保留原件。 / Import at Home to create a separate project. Includes draft, sources, available selected footage and recent output; not a full archive of models or job history. Unencrypted; keep private and retain originals. |
| 项目顶部 → 检查素材与估算耗时 / Check inputs & estimate | 区分明确复用、新生成和图解。按最近记录估算，不包含排队、试音与返工；磁盘为建议余量，并非上限。节点与权重另点兼容性检查。 / Uses recent recorded times, excluding queueing, voice generation and retries. Storage is a guideline. Check model compatibility separately. |
| 片段 → 音轨 → 字幕 / Audio → Captions | 确认音轨后，按停顿辅助分句，修改文字、时序、样式或导出 SRT。不改配音；不是语音转写。切换台词、音轨或画幅请重新对齐。 / Align against pauses, not ASR. Editing captions never changes spoken text. Realign after changing speech, track or aspect. |
| 历史任务 / History | 对比同一任务的单段重跑候选，并在原列表采用。只改字幕或版式时，选择已完成整片的「复用口播，只重新合成」，不要点全量生成。若口播不兼容，则拒绝复用。 / Compare alternate takes, select in the original list. For post-only edits choose Recompose on a completed full job; incompatible source changes are rejected. |
| 检查接缝 / Check cuts | 点击切点回放原成片；比较人物原片中部和两侧亮度、切点两侧音量和停顿。它不是人脸识别、口型评分或自动重试；短黑场或有意停顿需人工判断。 / Visual and audio indicators, not identity or lip-sync scores. Review flags manually. |
| 运行中心 / Operations | 多选项目，检查后再确认，留空则尽快排队。定时只代表最早开始，需要电脑保持唤醒、本机服务运行、所需模型就绪。按顺序处理，不中断外部任务。改稿或重启后重新核实，不确定时检查原任务再操作。 / Batch and schedule saved projects; start time is the earliest allowed. Keep computer awake and service running. Review changed or interrupted jobs before retrying. |
| 本地存储 / Storage | 仅清理超过 24 小时的可再生成 HTML 预览。隔离可恢复，不释放容量。永久删除需逐批核实再确认；不能撤销。 / Only eligible HTML preview caches. Quarantine is reversible. Permanent removal is separately confirmed and irreversible. |
| 视觉主题 / Visual themes | 知识讲解与 6 种演示模式共用 [22 套模板](VISUAL-TEMPLATES.md)，可限定到图解，或统一整片。外部 Agent 还可为支持的片段编写 [HTML 动画](SCENE-TIMELINE.md)。 / Use [22 themes](VISUAL-TEMPLATES.md#english) for graphics or the full edit in explainers and all six presentation modes. An agent can also author HTML animations for eligible segments. |

配置、模型与密钥不要放进项目包。移动到新机时请单独运行新机环境检查。 / Configure local tools and model runtimes separately; never include keys in a project.

