# 匹配算法设计文档

## 1. 问题定义

浙大非主校区学生（异地研究院、联合培养、实习等）因地理位置分散，在传统校园社交平台中被主校区用户"淹没"。本算法的目标是：**为每位用户推荐最有可能建立真实同城关系的匹配对象**，综合考虑地理位置、时间可行性、关系目标和活跃度。

## 2. 算法概览

采用**加权评分模型**，对每对 (用户A, 候选人B) 计算一个 0-100 分的匹配分。评分维度如下：

| 维度 | 权重范围 | 说明 |
|------|---------|------|
| 关系目标匹配 | 0-24 | 是否想找同类型关系 |
| 地理可达性 | 0-26 | 同城 / 交叉可达 / 可接受异地 |
| 通勤可行性 | 0-16 | 平均可接受通勤时长 |
| 时间匹配 | 0-20 | 见面频率偏好 + 时间段重叠 |
| 杭州返程交集 | 0-12 | 是否有同期返杭计划 |
| 同院/同所 | 0-8 | 是否在同一学院/研究院 |
| 年龄接近度 | 0-8 | 年龄差距 |
| 活跃度 | 0-8 | 最近登录时间 |

总分 = 各维度得分之和，理论最高 122 分（实际通常 30-90 分区间）。

## 3. 各维度详细设计

### 3.1 关系目标匹配（最大 24 分）

```
if (A.relationship_goal == B.relationship_goal) → +24
else → +8
```

**设计意图**：关系目标一致性是最基本的筛选条件。"认真恋爱"和"交朋友"的用户需求差异大，给予最高权重。

### 3.2 地理可达性（最大 26 分）

分为两个子维度：

**同城判断**：
```
normalizeCity(A.current_city) == normalizeCity(B.current_city) → same_city = true
```

**交叉城市可达性**：
```
myTargetCities = A.target_cities ∪ A.future_cities ∪ A.current_city
candidateTargetCities = B.target_cities ∪ B.future_cities ∪ B.current_city

crossMatch = (B.current_city ∈ A.targetCities)
           || (A.current_city ∈ B.targetCities)
           || (A.futureCities ∩ B.futureCities ≠ ∅)
           || (B.current_city ∈ A.futureCities)
           || (A.current_city ∈ B.futureCities)
```

**评分逻辑**：
```
if (same_city) → +20
else:
  if (crossMatch) → +14
  if (A.accepts_long_distance && B.accepts_long_distance) → +6
```

**设计意图**：非主校区用户最核心的痛点是地理隔离。同城直接给高分；目标城市交叉匹配体现了"我在宁波但想去杭州"这类流动性场景；接受异地是兜底条件。

### 3.3 通勤可行性（最大 16 分）

```
avgMaxTravel = (A.max_travel_hours + B.max_travel_hours) / 2

travelFeasible = same_city
              || (B.current_city ∈ myReachCities)
              || (A.current_city ∈ candidateReachCities)
              || (myReachCities ∩ candidateReachCities ≠ ∅)

if (travelFeasible):
  avgMaxTravel >= 5 → +16
  avgMaxTravel >= 3 → +12
  else → +8
```

**设计意图**：即使城市匹配，也需要双方都能接受实际的通勤时间。5小时对应高铁跨省，3小时对应省内城际。

### 3.4 时间匹配（最大 20 分）

**见面频率匹配**：
```
freqMap = { weekly: 4, biweekly: 2, monthly: 1, flexible: 3 }
freqDiff = |freqValue(A) - freqValue(B)|

freqDiff == 0 → +12
freqDiff <= 1 → +8
else → +4
```

**时间段重叠**：
```
timeSlotOverlap = (A.availability_slots ∩ B.availability_slots ≠ ∅)
if (timeSlotOverlap) → +8
```

**设计意图**：一个每周都想见面的人和一个只能每月见一次的人，即使同城也会产生矛盾。"弹性安排"被赋予接近每周的权重，因为它代表高配合度。

### 3.5 杭州返程交集（最大 12 分）

```
myHangzhouPlan = includesHangzhou(A.future_cities) || isHangzhou(A.current_city)
candidateHangzhouPlan = includesHangzhou(B.future_cities) || isHangzhou(B.current_city)

meReturnDays = daysUntil(A.next_hangzhou_date)
candidateReturnDays = daysUntil(B.next_hangzhou_date)

hangzhouDateOverlap = (meReturnDays >= -3 && candidateReturnDays >= -3)
                   && (|meReturnDays - candidateReturnDays| <= 14)

hasHangzhouOverlap = (myHangzhouPlan && candidateHangzhouPlan)
                  || hangzhouDateOverlap
                  || (myHangzhouPlan && isHangzhou(B.current_city))
                  || (candidateHangzhouPlan && isHangzhou(A.current_city))

if (hasHangzhouOverlap):
  if (hangzhouDateOverlap) → +12
  else → +7
```

**设计意图**：浙大主校区在杭州，很多异地学生会定期返杭。如果两人返杭时间相近（14天窗口），见面成本大幅降低。这是本平台区别于通用交友App的核心特色逻辑。

### 3.6 同院/同所（最大 8 分）

```
if (A.campus_or_institute == B.campus_or_institute) → +8
```

**设计意图**：同一学院/研究院的用户有更多共同话题和社交圈重叠。

### 3.7 年龄接近度（最大 8 分）

```
gap = |age(A) - age(B)|
gap <= 2 → +8
gap <= 5 → +5
else → +2
```

**设计意图**：适度偏好年龄相近，但不做硬性过滤。

### 3.8 活跃度（最大 8 分）

```
daysSinceActive = (now - B.last_active_at) / (1天)
daysSinceActive <= 1 → +8
daysSinceActive <= 7 → +5
else → +1
```

**设计意图**：优先推荐活跃用户，提升匹配成功率。

## 4. 推荐流程

```
1. 获取当前用户 profile
2. 查询所有非已 pass / 已 like 的候选人
3. 对每个候选人调用 evaluateMatch(me, candidate) 计算分数
4. 按分数降序排列，取 top N（默认 30，上限 60）
5. 返回结果（脱敏邮箱、隐藏敏感字段）
```

## 5. 复杂度分析

- **时间复杂度**：O(N)，N 为活跃用户数。每对评估为 O(1) 常数时间。
- **空间复杂度**：O(N)，存储候选人列表。
- **扩展方向**：当用户量超过 10K 时，可引入预筛选（城市索引、活跃度过滤）减少评估范围。

## 6. 与协同过滤的对比

| 方面 | 本算法（规则评分） | 协同过滤 |
|------|------------------|---------|
| 冷启动 | 无问题，基于属性评分 | 需要行为数据积累 |
| 可解释性 | 高，每个分数可追溯 | 低，黑盒 |
| 数据需求 | 仅需用户填写的 profile | 需要大量点击/喜欢行为 |
| 适用场景 | 小规模垂直社区 | 大规模平台 |

当前阶段选择规则评分，因为用户基数小、需要冷启动友好、且目标是高可解释性（用户能看到"同城""时间匹配"等标签）。

## 7. 未来改进方向

1. **引入地理位置距离**：用经纬度计算实际距离，替代城市名精确匹配
2. **行为反馈学习**：将用户的 like/pass 作为隐式反馈，动态调整各维度权重
3. **双向评分**：当前是单向评分，可引入"你也可能是 TA 的高分推荐"的双向优化
4. **时间衰减**：对长期未活跃的用户降低推荐权重
5. **多样性控制**：避免推荐列表中全是同一城市/同一学院的用户
