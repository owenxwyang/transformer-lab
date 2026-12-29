# 看见 Transformer

**输入「春夏秋冬→」，模型有多大把握接上「春」？如果切断一条注意力连接呢？**

在浏览器里拆开一个只有 5,024 个参数的 Transformer。可以逐层看向量怎样变化，屏蔽一条注意力连接，比较前后概率，也可以重新训练一份模型，观察它从随机猜测到学会复写的过程。

[打开实验室](https://owenxwyang.github.io/transformer-lab/) · [快速指南](docs/QUICKSTART.md) · [原理手册](docs/HANDBOOK.md) · [模型卡](docs/MODEL.md)

[![在实验室中选择注意力头并比较下一项预测](preview.png)](https://owenxwyang.github.io/transformer-lab/)

## 一分钟实验

1. 保留默认输入 `春夏秋冬→`，观察「春」的预测概率，约为 **99.90%**。
2. 选第 2 层、第 1 个头，上排点「→」，下排点「春」。同一模型屏蔽这条连接后，「春」的概率降至约 **0.20%**。
3. 点「比较四个头」。对照注意力权重、投影后的贡献和预测变化，看看三个指标给出的排序是否相同。
4. 把上排改成「秋」，再点「替换未来词」。核对过去位置的 logits 是否保持不变。

## 模型学了什么

Echo-4 有 2 层，每层 2 个注意力头。它从 12 个符号里读取四项，根据末尾箭头按原序或逆序复写。例如 `ABCD←` 的目标是 `DCBA`，随后输出结束符。模型从种子 4271 初始化，用合成数据训练 1,200 步。

在固定留出的 600 个复写样本上，贪心生成的完整序列含结束符全部正确。这个结果只衡量该任务。实验室里的分词、检索和工具调用另有独立实现，Echo-4 本身没有通用对话能力。

| 从哪里开始读 | 内容 |
| --- | --- |
| [计算核心](src/engine.js) | 注意力、前向传播和梯度 |
| [训练逻辑](src/learning.js) 和 [训练入口](train.js) | 训练步骤、损失与检查点 |
| [实验](src/experiments.js) 和 [独立参考计算](tests/reference.js) | 屏蔽、对照和数值核验 |
| [数据字典](docs/DATA.md) 和 [预训练权重](model/echo.js) | 张量布局、词表和文件格式 |

<details>
<summary>再试一个实验，比较 KV 缓存和完整解码</summary>

在缓存实验里固定输入和采样设置，逐步生成。先比较两条路径的预测差异，再看保存的键和值怎样随序列增长。短序列的单次计时受浏览器调度影响，适合观察计算过程。

![KV 缓存与完整解码对照](evidence/cache.png)

</details>

## 离线使用

```sh
git clone https://github.com/owenxwyang/transformer-lab.git
cd transformer-lab
```

用浏览器打开 `index.html`，保留同级的 `src/` 和 `model/`。无需服务器、框架、账号或 API 密钥。进入「训练场」可以训练独立副本，每次最多 120 步，支持暂停和恢复。实验记录可以在本地导出或导入。

## 验证和复现

以下命令使用 Node.js 22+，无需安装依赖。训练输出目录应当尚不存在。

```sh
node tests/entry.js
node tests/features.js
node tests/numeric.js
node train.js reproduce
node train.js resumed model/step-600.json 1200
node tests/verify-model.js reproduce resumed
```

最后三条命令分别从头训练、从第 600 步续训，再比较两条路径的权重、预测和检查点。不同 JavaScript 引擎可能产生浮点差异，判读方法见[模型卡](docs/MODEL.md)。

[数值和浏览器测试记录](docs/ACCEPTANCE.md) · [参考资料与实现范围](docs/SOURCES.md) · [素材说明](LICENSE.txt)
