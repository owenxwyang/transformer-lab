# 05　数据与代码字典

[主入口](../index.html)　·　[模型卡](MODEL.md)　·　[原理手册](HANDBOOK.md)

## 1　源文件关系

| 文件 | 对外名称 | 责任 |
|---|---|---|
| [engine.js](../src/engine.js) | Net | 形状、初始化、字符映射、矩阵前向、反传、差分、Adam |
| [learning.js](../src/learning.js) | Learn | 切分、评估、二元基线、批次、优化器状态、校验 |
| [experiments.js](../src/experiments.js) | Exp | 查询行、向量、未来替换、分布、频率、缓存计时、单参数更新 |
| [codec.js](../src/codec.js) | Codec | 独立码点级 BPE 合并与回读 |
| [pipeline.js](../src/pipeline.js) | Pipeline | 文档、分块、索引、别名、重排、工具白名单和模拟策略 |
| [course.js](../src/course.js) | Course、Paths | 十站原理、预设、挑战、答案和学习路径 |
| [jobs.js](../src/jobs.js) | startJob | Worker 与分片回退、暂停和取消 |
| [session.js](../src/session.js) | Session | 参数允许范围、实验记录、读写校验、CSV |
| [ui.js](../src/ui.js) · [focus.js](../src/focus.js) | 展示函数 | 通用控件、表格、SVG、输入和注意力对照 |
| [views.js](../src/views.js) · [app.js](../src/app.js) | 其余站点与事件 | 界面、事件与模型状态。样式见 [style.css](../src/style.css) |
| [train.js](../train.js) | Node 命令 | 从初值训练、恢复及导出本机产物 |

这些脚本按 HTML 顺序加载。既不 fetch 文件也不访问服务器。浏览器通过已载入的函数构造 Worker，Node 通过 CommonJS 引用同一数值实现。

## 2　训练输入与词表

- 词表见 [vocab.json](../model/vocab.json)。ID 从 0 到 15，依次为 `<未知> <结束> 春 夏 秋 冬 山 海 星 月 A B C D → ←`。界面用 UNK、END 表示前两个。ID 0 在真实输入表外回退时使用。ID 1 只作结束目标。
- `Learn.data()` 产生 train、valid、test 三个数组。一项为 `{ids,targets,template}`。ids、targets 各长 9，targets 的前 4 个 −1 不参与监督。template 是相等关系，分组配额见[模型卡](MODEL.md)。
- 教学分词表的初始码点按首次出现排序。可保护特殊串。编码项 `id,text,tag,cp,offset,width,chars` 分别表示 ID、文字、保留位标志、码点起点、UTF-8 字节起点、字节长和码点长。界面用 0 起始的半开区间。教学词表不会写入 Echo-4。

## 3　矩阵、权重和状态

所有浮点权重在内存为行优先 Float64Array。形状 [r,d] 的元素 (i,j) 访问 `a[i*d+j]`。JSON 用普通数值数组存储。计算均用未舍入值，表格和图中保留位数可不同。

| 键 | 形状 | 用途 |
|---|---:|---|
| E、P | [16,16]、[9,16] | 词表、位置 |
| 0g1、0b1、0g2、0b2 | 各 [1,16] | 第 1 块两个 LN 的增益和偏置 |
| 0Q、0K、0V、0O | 各 [16,16] | 第 1 块的查询、键、值和输出投影 |
| 0U、0u、0W、0w | [16,32]、[1,32]、[32,16]、[1,16] | 第 1 块前馈的权重与偏置 |
| 1 开头的相同后缀 | 同第 1 块 | 第 2 块 |
| g、b、Y、y | [1,16]、[1,16]、[16,16]、[1,16] | 最终 LN 与词表投影 |

前向 `layers[l]` 中 x、ln1.y、q、k、v、cat、att、r、ln2.y、mlp、out 都是 [n,16]，pre、act 为 [n,32]。score 和 p 的展平下标为 `(head*n+i)*len+j`。无缓存时 len=n。增量时 n 是新输入行数，len 是既有缓存长度加上新行数，此时 k、v 的行数为 len。输出 logits 为 [n,16]，next 是最后一行，probs 是该行概率。热图中的「−∞」只用于遮罩后的分数，绝不作为权重保存。

## 4　训练产物

| 文件 | 结构 |
|---|---|
| [echo.js](../model/echo.js) | `format=echo4.model.1`，包含 id、vocab、w、meta。id 是有序权重 JSON 的 32 位非加密校验标识。入口先检词表、标识和各张量形状，再转为 Float64 |
| [step-600.json](../model/step-600.json) · [step-1200.json](../model/step-1200.json) | `format=echo4.resume.1`，step、random、m、v、w 为累计步数、32 位取样状态、一阶矩、二阶矩、完整参数。续训脚本会重新生成相同数据 |
| [train.jsonl](../model/train.jsonl) | 每行是独立 JSON。按顺序为运行配置 info、曲线 point、四条样本支线 overfit、最终 id 与 results 汇总 |

`meta.info` 记录版本、平台、种子、分组、开始与结束步和 UTC 开始时间。curve、overfit 对应两组实测曲线，tiny 是四样本的 ID。checks 的六条固定前缀都含 16 个 logits 和 16 个 p。results 按集合和 模型 initial、bigram、trained 分组。

`loss` 为监督位置的平均交叉熵，单位 nat。`acc` 含结束位，`body` 忽略结束位，`exact` 要求一条所有监督位置都正确，`n` 为样本数。逐步 point 还包含 lr、mag、scale，分别是更新步长、裁剪前全局梯度范数和裁剪系数。时间单位为秒，浏览器 KV 对照另用毫秒。

## 5　学习记录和导入

本地存储键为 `echo4.lens.session.v1`。导出 JSON 由 data 与 check 组成。check 用于发现意外损坏，不提供身份认证。上传只解析 JSON，最大 1,400,000 字节。校验失败不改原记录。可以在记录中撤回一次导入或重置。自训副本只用生成数据，不读提示框训练。

| data 字段 | 内容 |
|---|---|
| version、page、model | lens.session.1，当前站 0–9，模型 0 预训练 / 1 初值 / 2 最近保存自训 |
| presets、settings | 各站预设选择和数值/布尔参数。layer、head 从 0 开始，p 为累计阈值，k 为词表候选数，top 为检索数 |
| done、answers、mistakes | 十项挑战结果、30 题当前答案（−1 未答，0–2 选项）、曾答错标志 |
| paths | 一分钟 5 步、开发课 10 站、七天 7 项的 22 个布尔记录 |
| checkpoint、run | 浏览器训练可恢复状态或 null；最近最多 81 行 [步数,最后批次损失,训练子集损失,验证子集损失,验证子集准确率] |
| snapshots | 最近最多 30 条，点击「记录实验」产生。每条含 page、preset、model、custom、settings、values、position、weights、step |

position 用五个数字表示查询、屏蔽键、手选目标、手算所选键、曲线类型。目标或键为 −1 时自动选择。weights 为八位权重标识、initial 或 none。step 为关联的自训步数。历史自训摘要仅记录标识，只有最近自训副本包含权重。重新带入设置时会沿用当前可用版本。自由输入不写入存储和导出，故不能直接重放自定义问题、工具参数、文本或历史中未保留的旧模型。

| 工作台 | values 按顺序的含义 |
|---|---|
| 1 | 字节、码点、输出 token 数、合并轮数 |
| 2 | 两个位置编号（1 起始）、两层后表示最大绝对差 |
| 3 | 原始首选概率、屏蔽后同一项概率、差值（百分点） |
| 4 | 末行 logits 最大变化、原始损失、干预损失 |
| 5 | 中心差分绝对误差、原损失、标量更新后的损失 |
| 6 | 与 run 中最新一行一致 |
| 7 | 正概率项数、最终概率和、频率最大误差 |
| 8 | 测量步数、最大 logits 差、末步 KV 载荷字节 |
| 9 | 块数、召回候选数、抽取句数、已发现冲突 0/1 |
| 10 | 成功调用数、逻辑毫秒、事件数 |

可下载的表仅使用固定词表、合成材料与训练统计。CSV 为带 BOM 的 UTF-8，行末 CRLF，字段加双引号并将内部双引号成对转义。公式样文本在起始位置加单引号防止表格应用当作公式处理，数值负数仍为数值文本。筛选与排序后导出当前可见顺序。原始矩阵的索引顺序保留，可键盘横移。

## 6　可观测的检索和工具

D01–D07 为文档，D01.1 表示第一句，D01#1 表示当前分块方案的第一块。分块粒度改变后句号编号稳定，块号和分数可变。T01 是虚构船班，内部以当日 0 点后的分钟数存储，未跨日查找。

| 函数 | 精确参数 | 行为 |
|---|---|---|
| calc | a、op、b | 两个有限数，绝对值 ≤10⁶，支持四则，拒绝除零和非有限结果 |
| ferry | station、after | 北码头或南码头，HH:MM，取不早于给定时刻的当日首班 |
| course | q | 1–80 个 UTF-16 单元，必须匹配课程资料，随结果返回句号编号 |

运行只记录事件、成功返回次数、来源、逻辑预算消耗、停止状态和可用结果。实际没有模型思维文本、联网、执行代码或系统写操作。
