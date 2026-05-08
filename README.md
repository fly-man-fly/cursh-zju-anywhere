# Cursh ZJU Anywhere (浙大心桥)

一个面向浙江大学在读生（本科/硕博）与校友的同城（非杭州主校区）恋爱匹配平台。专注服务于异地研究院、研究所等非主校区 ZJUer，解决因人群基数小而在现有匹配中被主校区淹没的问题。

## 功能

**用户系统**
- 学校邮箱注册（白名单域名限制 `zju.edu.cn` / `zuaa.zju.edu.cn`）
- 邮箱验证码注册 + 密码登录 + 验证码登录
- 忘记密码 / 重置密码
- 开发环境自动返回验证码，便于本地调试

**资料与匹配**
- 用户资料填写（身份、城市、见面频率、关系目标、兴趣爱好等）
- 头像上传 + 照片墙（最多6张）
- 多维评分匹配算法（详见 [docs/matching-algorithm.md](docs/matching-algorithm.md)）
- 主页推荐：同城校友 / 可通勤范围 / 时间匹配 / 杭州返程交集

**社交互动**
- 感兴趣 / 跳过操作
- 互相喜欢检测（双方互相 like 后解锁聊天）
- 实时聊天（轮询模式，5秒刷新）
- 消息列表 + 未读计数

**安全**
- JWT Token 认证
- 验证码发送频率限制（每分钟最多3次）
- 文件归属校验（不能删除别人的头像/照片）
- 邮箱脱敏展示

**游客模式**
- 免登录体验完整匹配流程
- 虚拟身份 + 虚拟匹配数据

## 技术栈

| 层 | 技术 |
|---|------|
| 后端 | Node.js + Express |
| 数据库 | SQLite (better-sqlite3, WAL 模式) |
| 前端 | 原生 HTML/CSS/JS (无框架依赖) |
| 认证 | JWT + bcrypt |
| 文件上传 | multer |

## 匹配算法

采用加权评分模型，综合 8 个维度对每对用户计算匹配分：

- **关系目标匹配** (0-24分)：关系目标一致性
- **地理可达性** (0-26分)：同城 + 目标城市交叉 + 异地接受度
- **通勤可行性** (0-16分)：可接受通勤时长
- **时间匹配** (0-20分)：见面频率偏好 + 时间段重叠
- **杭州返程交集** (0-12分)：返杭时间窗口重叠（特色逻辑）
- **同院/同所** (0-8分)：学院/研究院匹配
- **年龄接近度** (0-8分)：年龄差距
- **活跃度** (0-8分)：最近登录时间

详细设计见 [docs/matching-algorithm.md](docs/matching-algorithm.md)。

## 快速启动

```bash
# 1. 安装依赖
npm install

# 2. 配置环境变量
cp .env.example .env

# 3. 启动服务（开发模式，自动返回验证码）
npm run dev

# 4. 打开浏览器
# http://localhost:4000
```

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `PORT` | 服务端口 | `4000` |
| `JWT_SECRET` | JWT 签名密钥 | `dev_secret_change_me` |
| `NODE_ENV` | 环境 | `development` |
| `DB_PATH` | SQLite 文件路径 | `./data/app.db` |
| `ALLOWED_EMAIL_DOMAINS` | 允许注册的邮箱域名 | `zju.edu.cn,zuaa.zju.edu.cn` |

## 目录结构

```text
.
├── docs/
│   └── matching-algorithm.md    # 匹配算法设计文档
├── public/
│   ├── app.js                   # 前端逻辑（SPA）
│   ├── index.html               # 入口页面
│   └── styles.css               # 样式
├── server/
│   ├── app.js                   # Express 路由 + 业务逻辑
│   ├── auth.js                  # JWT 签发/验证
│   ├── db.js                    # SQLite 初始化 + 迁移
│   ├── matching.js              # 匹配评分算法
│   └── schema.sql               # 数据库表结构
├── .env.example
├── package.json
└── README.md
```

## API 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/auth/request-code` | 发送邮箱验证码 |
| `POST` | `/api/auth/verify-code` | 验证码注册 |
| `POST` | `/api/auth/login` | 密码登录 |
| `POST` | `/api/auth/login-code` | 验证码登录 |
| `POST` | `/api/auth/reset-password` | 重置密码 |
| `GET` | `/api/me` | 获取当前用户+资料 |
| `PUT` | `/api/me/profile` | 更新资料 |
| `GET` | `/api/matches` | 获取匹配推荐 |
| `POST` | `/api/like/:id` | 感兴趣 |
| `POST` | `/api/pass/:id` | 跳过 |
| `GET` | `/api/mutual-likes` | 互相喜欢列表 |
| `GET` | `/api/conversations` | 会话列表 |
| `GET` | `/api/messages/:id` | 获取聊天记录 |
| `POST` | `/api/messages` | 发送消息 |
| `POST` | `/api/upload/avatar` | 上传头像 |
| `POST` | `/api/upload/photos` | 上传照片 |
| `DELETE` | `/api/upload/photos/:name` | 删除照片 |
| `POST` | `/api/report` | 举报用户 |

## 说明

- `NODE_ENV=development` 时，验证码会直接返回在响应的 `dev_code` 字段中
- 生产环境需接入真实邮箱服务（如 SMTP / SES）
- 聊天功能基于轮询（5秒间隔），大规模场景可升级为 WebSocket
