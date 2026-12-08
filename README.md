# 品质装备数值加成（Quality Equipment Stats）

为《Stonehearth》制作的开源Mod，完整适配**原版游戏**与**ACE社区拓展（Authorized Community Expansion，创意工坊ID：1577375188）**，使装备品质（精良、卓越、大师级）不仅提升价值与美观度，还真实提升装备的战斗数值。

## 核心功能

1. **动态价值换算公式**：默认自动读取游戏当前生效的 `item_quality.bonuses.net_worth` 价值加成表，按平方根换算为装备属性倍率：
   - 装备属性倍率 = `√(1 + 当前品质的价值加成)`
   - 最终属性（精良及以上）= `max(基础属性 + 1, 四舍五入(基础属性 × 倍率))`
   - 各品质默认实际倍率：

| 品质 | ACE价值加成 | ACE默认装备倍率 | 原版价值加成 | 原版默认装备倍率 |
| --- | --- | --- | --- | --- |
| 普通（Q1） | +0% | 1.00倍（+0%） | +0% | 1.00倍（+0%） |
| 精良（Q2） | +60% | 约1.26倍（+26.5%） | +100% | 约1.41倍（+41.4%） |
| 卓越（Q3） | +150% | 约1.58倍（+58.1%） | +250% | 约1.87倍（+87.1%） |
| 大师级（Q4） | +400% | 约2.24倍（+123.6%） | +1000% | 约3.32倍（+231.7%） |

2. **全战斗装备覆盖**：
   - **近战武器与远程武器**：加成 `base_damage` 与 `base_ranged_damage`（完整保留ACE的 `muscle_multiplier`、受击修正与攻城伤害规则）
   - **防御炮塔**：箭塔等攻城防御设施的品质同样提升远程伤害
   - **盔甲、头盔、盾牌与带护甲饰品**：按每件装备各自品质加成防御力（`base_damage_reduction`）
   - **牧师法典/治疗武器**：加成 `base_healing`，兼容ACE的受治疗量修正
   - **城镇军力评分**：同步反映高品质装备带来的战力提升

3. **小人智能换装适配**：
   - **ACE环境**：增强 `get_value`，在保留职业装备偏好（如双手、双持、重甲偏好）与季节衣物权重的前提下，让小人优先换装高品质强力装备。
   - **原版环境**：修复原版不因品质升级同类装备的问题。

4. **全UI同步显示**：
   - 角色面板「装备」列表的攻击力与防御力列直接显示加成后数值与增量，如 `+25 (+9)`。
   - 库存、商店、角色装备、背包与地面装备的悬浮提示均同步显示攻击力、防御力、治疗量与有效装备优先级（ACE）。

## 安装与存档兼容性

1. 将 `quality_equipment_stats.smod` 直接放入游戏根目录的 `mods` 文件夹（常见路径：`Steam\steamapps\common\Stonehearth\mods\`），无需解压。
2. 启动游戏，在主菜单「Mods（模组）」列表中勾选 **Quality Equipment Stats / 品质装备数值加成** 即可生效。
3. **完全兼容旧存档，随时可安全卸载**：本Mod不写入任何自定义存档数据，旧存档中已有的高品质装备读档后立即生效，移除Mod后也不会损坏存档。

---

## 玩家自定义数值教程

如果你想把加成调得更保守、更强力，或直接指定每个品质的固定倍率，只需修改本Mod里的 `data/constants.json` 文件即可。**服务端实际战斗计算与前端UI显示会自动同步读取该配置。**

### 第一步：找到并打开配置文件

根据你的安装方式二选一：

- **方式A（直接修改 `.smod` 压缩包，推荐）**：
  1. 用 7-Zip、WinRAR 或 Bandizip 打开 `Stonehearth\mods\quality_equipment_stats.smod`。
  2. 进入包内的 `quality_equipment_stats\data\` 目录，用记事本或代码编辑器打开 `constants.json`。
  3. 修改并保存，在压缩软件提示“是否更新压缩包内文件”时点击确认即可。
- **方式B（解压为文件夹修改）**：
  1. 将 `quality_equipment_stats.smod` 后缀临时改为 `.zip` 并解压。
  2. 将解压出来的 `quality_equipment_stats` 文件夹放进 `Stonehearth\mods\` 目录。
  3. **删除或移走原来的 `quality_equipment_stats.smod` 文件**（避免游戏同时加载两份同名Mod）。
  4. 打开 `Stonehearth\mods\quality_equipment_stats\data\constants.json` 修改保存。

### 第二步：按需求修改数值

默认配置内容如下：

```json
{
   "constants": {
      "quality_equipment_stats": {
         "net_worth_exponent": 0.5,
         "min_bonus_on_higher_quality": 1,
         "custom_multipliers": []
      }
   }
}
```

提供**两种改法**（若同时设置，`custom_multipliers` 优先）：

#### 改法一：直接填各品质固定倍率（最直观，推荐普通玩家）

将 `custom_multipliers` 从 `[]` 改为4个数字的数组，依次对应 **普通、精良、卓越、大师级** 的倍率：

- **温和平衡版**（普通1倍、精良+15%、卓越+35%、大师级+70%）：
  ```json
  "custom_multipliers": [1.0, 1.15, 1.35, 1.7]
  ```
- **偏爽快版**（普通1倍、精良+30%、卓越+75%、大师级+150%）：
  ```json
  "custom_multipliers": [1.0, 1.3, 1.75, 2.5]
  ```
- **神器碾压版**（普通1倍、精良2倍、卓越3倍、大师级5倍）：
  ```json
  "custom_multipliers": [1.0, 2.0, 3.0, 5.0]
  ```
- 想恢复默认的价值平方根换算公式，只要把 `custom_multipliers` 改回 `[]` 即可。

#### 改法二：调整价值换算指数 `net_worth_exponent`（动态适配原版/ACE）

保持 `"custom_multipliers": []` 为空数组，只改 `net_worth_exponent`（公式：`(1 + 品质价值加成) ^ net_worth_exponent`）：

| `net_worth_exponent` | 风格说明 | ACE下 精良 / 卓越 / 大师级 | 原版下 精良 / 卓越 / 大师级 |
| --- | --- | --- | --- |
| `0.25` | 温和微调 | +12% / +26% / +50% | +19% / +37% / +82% |
| `0.5` | 默认（平方根） | +26% / +58% / +124% | +41% / +87% / +232% |
| `0.75` | 强力成长 | +42% / +99% / +234% | +68% / +156% / +504% |
| `1.0` | 1:1等比价值倍率 | +60% / +150% / +400% | +100% / +250% / +1000% |

#### 保底增量开关 `min_bonus_on_higher_quality`

- 默认为 `1`：精良及以上品质（且倍率大于1）时，至少提供 `+1` 属性加成，防止基础防御为 `1` 的布帽等装备四舍五入后没有提升。
- 改为 `0`：关闭保底，完全按四舍五入计算。

### 第三步：重启游戏生效

修改保存后，**重启《Stonehearth》**即可在战斗与全部UI界面中看到新数值。

> **修改注意事项**：
> - `constants.json` 必须是合法JSON格式：除最后一行属性外每行末尾需保留英文逗号 `,`，不要使用中文逗号或多余尾逗号。
> - 如果你是其他Mod作者，也可以直接在自己的Mod中通过 `mixintos` 混入 `stonehearth:data:constants` 覆盖 `quality_equipment_stats` 字段，无需修改本Mod本体。

---

## 开发者打包与同步

在项目根目录下运行 PowerShell 脚本，即可同步源码至本地游戏 `mods` 目录并在 `dist/` 生成 `.smod` 安装包：

```powershell
powershell -ExecutionPolicy Bypass -File .\build_and_sync.ps1
```

## 作者与开源协议

- **作者**：[PurpleDuck810](https://github.com/PurpleDuck810)
- **开源协议**：本项目基于 [MIT License](LICENSE) 开源，欢迎自由使用、修改、二次创作及提交PR。

## 免责声明

本项目为非官方社区Mod，不隶属于 Radiant Entertainment 或 Stonehearth ACE 开发团队。
