# 01　资料、版本和实现边界

本地实现版本为 Echo-4 1.0，页面版本 1.0.0。下表按 2026-12-27 核对，链接指向公开原始资料或官方文档。页面与测试无需这些网络资源。点击外部链接才会离开离线包。

| 编号 | 公开资料 | 对应实现与取舍 |
|---|---|---|
| R01 | Vaswani 等，[Attention Is All You Need](https://arxiv.org/abs/1706.03762v7)，2017，§3.1–3.5 | 缩放点积、因果遮罩、多头拼接和残差。我们的任务只保留解码器自注意力，不含编码器或跨注意力。位置向量采用学习表。 |
| R02 | Ba、Kiros、Hinton，[Layer Normalization](https://arxiv.org/abs/1607.06450)，2016 | 每一行单独在特征轴上求均值和总体方差。ε 取 10⁻⁵ 是实现参数。 |
| R03 | Xiong 等，[On Layer Normalization in the Transformer Architecture](https://arxiv.org/abs/2002.04745v2)，2020 | 两次归一化都放在子层之前，结尾再归一化。本项目不以该论文预测本机训练是否收敛。 |
| R04 | Hendrycks 与 Gimpel，[Gaussian Error Linear Units (GELUs)](https://arxiv.org/abs/1606.08415v5)，2016 | 采用 tanh 近似与其解析导数。原始 Transformer 的前馈非线性与此不同。 |
| R05 | Kingma 与 Ba，[Adam: A Method for Stochastic Optimization](https://arxiv.org/abs/1412.6980v9)，2014，Algorithm 1 | 实现一阶矩、二阶矩及偏差修正。全局范数裁剪、预热和余弦调度由本项目设定。 |
| R06 | Sennrich、Haddow、Birch，[Neural Machine Translation of Rare Words with Subword Units](https://aclanthology.org/P16-1162/)，ACL 2016，§3 | 取频繁相邻对迭代合并。教学实验直接以 Unicode 码点为底，跨空格处理，提供显式字面量回退。训练模型输入只用固定字符表。 |
| R07 | Holtzman 等，[The Curious Case of Neural Text Degeneration](https://arxiv.org/abs/1904.09751v2)，2020 | 核采样的最短累计前缀。先 k 后 p、并列按 ID 和零温度规则由本项目规定。 |
| R08 | Jain 与 Wallace，[Attention is not Explanation](https://arxiv.org/abs/1902.10186v3)，2019 | 限制权重解读。这里提供具体键屏蔽与头消融，未宣称移植文中实验或得到通用因果结论。 |
| R09 | Shazeer，[Fast Transformer Decoding: One Write-Head is All You Need](https://arxiv.org/abs/1911.02150)，2019，§2 | 参考常规增量解码。Echo-4 两个头各自有 K/V，不使用文中主张的多查询共享。 |
| R10 | Hugging Face，[Caching](https://huggingface.co/docs/transformers/v4.53.3/en/cache_explanation)，Transformers v4.53.3 | 对照预填、追加及缓存位置。自行分配 Float64Array，按有效载荷统计，不导入框架。 |
| R11 | Lewis 等，[Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks](https://arxiv.org/abs/2005.11401v4)，2020 | 参考外部证据检索的思路，课堂管道采用人工标签、稀疏召回和原句抽取。没有训练稠密检索器或生成器。 |
| R12 | scikit-learn，[TfidfTransformer](https://scikit-learn.org/stable/modules/generated/sklearn.feature_extraction.text.TfidfTransformer.html)，核对版本 1.10.0 | 平滑 IDF 与余弦的参考。JS 自写词项统计、额外查询词处理和重排。 |
| R13 | Yao 等，[ReAct: Synergizing Reasoning and Acting in Language Models](https://arxiv.org/abs/2210.03629v3)，2023 | 仅借鉴动作与观察循环。这里由明确规则路由，展示请求、拒绝、重试和返回值，不生成私有思维链。 |

## 数据与再分发

- 回声任务由 12 个基本符号与两个方向生成。语料、四样本支线、词表、权重、图表、实验题、图标和说明均在本地创作或由本项目脚本生成。
- 雾岛的文档 D01–D07、班次 T01、票价与教室都属虚构。没有导入聊天记录、网页正文、公司数据、外部模型参数或版权训练语料。
- 包内原创程序、配套合成数据及文档使用 [随附许可](../LICENSE.txt)。上表仅列题名与链接，论文和官方文档的版权归各自权利人。系统字体、浏览器、Node.js 与 Python 未随包分发。
- 没有对任何闭源模型内部实现作假设。所有实验结论均限于指定模型、样本和测量配置。
