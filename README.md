# MentorMatch

Прототип мобильного приложения, которое помогает найти наставника. Человек заполняет короткую анкету, листает карточки и видит, почему ему предложили именно этого кандидата. Если интерес взаимный, получается мэтч.

**[Посмотреть демо](https://mentormatch-livid.vercel.app/demo)**: регистрация не нужна, профили вымышленные.

*In English: a mobile app prototype for finding a mentor. Fill in a short profile, swipe through candidates and see why each one was suggested. The interface is in Russian. Diploma project.*

| Лента | Почему этот кандидат | Мэтчи |
|---|---|---|
| ![Лента кандидатов](docs/screenshots/feed.png) | ![Подробный профиль с причинами подбора](docs/screenshots/reasons.png) | ![Список мэтчей](docs/screenshots/matches.png) |

## Обзор

Дипломный проект. Главная идея: подбор должен быть понятным, поэтому в профиле кандидата есть блок «Почему этот кандидат» с причинами.

Подбор работает в двух режимах:

- **Классический** сравнивает отрасль, навыки, цель, уровень и формат общения.
- **AI** сравнивает по смыслу, что один человек ищет и чем другой может помочь.

Технические подробности обоих режимов описаны ниже.

## Функциональность

- **Демо без регистрации** (`/demo`): вымышленные профили, данные хранятся только во вкладке браузера, запросов к базе нет. AI-режим в демо недоступен
- Email/password авторизация (вход и регистрация на одной странице)
- 3-шаговый онбординг с сохранением черновика в localStorage
- Загрузка аватара в Supabase Storage
- Лента кандидатов: hard-фильтры (формат, срок) в RPC, клиентское ранжирование
- **Тумблер «Классический / AI»** в шапке ленты — переключение алгоритма ранжирования без перезагрузки
- **AI-ранжирование** через pgvector + асимметричный cosine similarity (intent ↔ expertise эмбеддинги, модель `multilingual-e5-small` 384 dim)
- Swipe-жесты + кнопки like/pass
- Атомарное создание мэтча при взаимном like (SECURITY DEFINER RPC)
- Bottom sheet с детальным профилем кандидата в ленте
- Попап «Это мэтч!» при взаимном лайке
- Список мэтчей с переходом на профиль
- Просмотр своего профиля (`/profile/me`)
- Редактирование профиля через онбординг (повторный вход)
- Настройки: тёмная тема, выход из аккаунта, удаление аккаунта
- Удаление аккаунта через Supabase Edge Function (JWT-верификация + admin API)

## Что не входит в MVP

- Чат и обмен сообщениями
- Push-уведомления
- Подписки и платежи
- Административная панель
- Локализация интерфейса (только русский UI; AI-модель multilingual работает на любых языках профилей)
- Behavioral-сигналы (LightFM на свайпах) — на roadmap после защиты

## Технологический стек

| Слой | Технология |
|---|---|
| Frontend | React 19 + Vite |
| Анимации / Swipe | Framer Motion |
| Стили | Tailwind CSS + CSS variables |
| Backend-as-a-Service | Supabase (Auth, PostgreSQL, Storage, RPC, pgvector) |
| Edge Function | Deno (Supabase Functions) |
| Эмбеддинги | `intfloat/multilingual-e5-small` (sentence-transformers, 384 dim) |
| LLM-as-a-judge | GitHub Models — `openai/gpt-4o-mini` (бесплатно) |
| Хостинг | Vercel (frontend) |

## Архитектура

```
Browser
  └── React App (Vite)
        ├── AuthContext (auth session + profile gate)
        ├── PrivateRoute / ProfileRoute (route guards)
        ├── Pages: Login, Onboarding, Swipe, Matches, Profile, Settings
        ├── UI-тумблер «Классический / AI» в шапке ленты
        └── utils/api.js (все Supabase вызовы; в демо — utils/demoApi.js)
              ├── RPC: api_get_feed, api_get_feed_v2, api_submit_swipe, api_get_profile
              └── Storage: avatars bucket

Supabase
  ├── Auth (email/password, JWT)
  ├── PostgreSQL + pgvector
  │     ├── profiles (role, industry, tags, format, commitment,
  │     │            intent_embedding vector(384), expertise_embedding vector(384))
  │     ├── swipes   (from_user_id, to_user_id, direction)
  │     └── matches  (user1_id, user2_id) — unique pair index
  ├── HNSW индексы на cosine для обоих эмбеддингов
  ├── RLS policies (profiles/swipes/matches)
  └── Edge Function: delete-my-account

Offline pipeline (scripts/embeddings)
  ├── compute_embeddings.py — пересчёт intent_embedding и expertise_embedding
  └── evaluate.py — Precision@5 / NDCG@5 / Hit@1 через LLM-as-a-judge
```

### Алгоритмы ранжирования

**1. Классический (`src/utils/matching.js`)** — взвешенная сумма по 5 параметрам:

| Параметр | Вес |
|---|---|
| Совпадение отрасли | 30 |
| Jaccard similarity тегов | 25 |
| Релевантность цели (keyword matching) | 20 |
| Близость уровня | 15 |
| Совместимость формата | 10 |

Кроме того, пользователь может отфильтровать ленту по формату и сроку: эти hard-фильтры применяет RPC `api_get_feed`. Кандидаты из той же отрасли выводятся первыми, внутри групп — по убыванию score.

**2. AI (`api_get_feed_v2_asymmetric`)** — асимметричный семантический матчинг:

- Для каждого профиля считается **два эмбеддинга**:
  - `intent_embedding` — что человек **ХОЧЕТ** (request + goal + tags + role + industry + level).
  - `expertise_embedding` — что человек **УМЕЕТ** (bio + goal + tags + role + industry + level).
- Сравнение асимметричное:
  - Для menti: `me.intent ↔ candidate.expertise`.
  - Для mentor: `me.expertise ↔ candidate.intent`.
- Метрика — косинусное сходство нормированных векторов, top-K через HNSW.
- Hard-фильтры формата и срока применяются на уровне SQL.

Тумблер в UI переключает между двумя алгоритмами без перезагрузки страницы.

## Структура проекта

```
mentor-match/
├── src/
│   ├── App.jsx                    # Routing + layout (topbar/bottom-nav)
│   ├── main.jsx                   # Entry point
│   ├── index.css                  # Global styles + CSS variables
│   ├── context/
│   │   ├── AuthContext.jsx        # Auth state, profile gate, session cache
│   │   ├── useAuth.jsx            # Auth context hook
│   │   ├── ThemeContext.jsx       # Dark/light theme state
│   │   └── useTheme.jsx           # Theme context hook
│   ├── components/                # Route guards (PrivateRoute, ProfileRoute)
│   ├── layouts/                   # App-уровневые layouts (topbar + bottom-nav)
│   ├── constants/
│   │   └── profileEnums.js        # Canonical enum values + normalization
│   ├── utils/
│   │   ├── supabase.js            # Supabase client init
│   │   ├── api.js                 # All Supabase calls (RPC, Storage, Auth)
│   │   ├── matching.js            # Client-side rule-based scoring + ranking
│   │   └── ui.js                  # UI helpers (initials, label resolvers)
│   ├── sections/
│   │   ├── FeedFilters.jsx        # Hard-фильтры формата и срока в шапке ленты
│   │   ├── SwipeCard.jsx          # Карточка кандидата + жесты
│   │   ├── ProfileSheet.jsx       # Bottom sheet с деталями кандидата
│   │   └── MatchPopup.jsx         # Попап «Это мэтч!»
│   ├── styles/                    # Tokens, glass, swipe, profile-view, settings, …
│   └── pages/
│       ├── LoginPage.jsx          # Login + Register (single page)
│       ├── OnboardingPage.jsx     # 3-step onboarding + avatar upload
│       ├── SwipePage.jsx          # Feed + swipe gestures + match popup + AI/Rule тумблер
│       ├── MatchesPage.jsx        # Matches list
│       ├── ProfilePage.jsx        # Match's profile (/profile/:id)
│       ├── MyProfilePage.jsx      # Own profile (/profile/me)
│       └── SettingsPage.jsx       # Тёмная тема, sign out, delete account
├── scripts/
│   └── embeddings/
│       ├── compute_embeddings.py  # Рассчитывает intent + expertise эмбеддинги
│       ├── evaluate.py            # Метрики rule vs AI через LLM-as-a-judge
│       └── requirements.txt
└── supabase/
    └── functions/
        └── delete-my-account/
            ├── index.ts           # Edge Function (Deno)
            └── README.txt         # Deploy instructions
```

## Локальный запуск

### Предусловия

- Node.js 18+
- Для демо Supabase не нужен: достаточно любых значений в `.env.local`, например `https://example.supabase.co` и `demo`, и адреса `/demo`
- Для полной версии — Supabase проект с таблицами, RLS и RPC. SQL-схемы в репозитории пока нет, ниже есть краткое описание

### Установка

```bash
npm install
```

### Конфигурация

Создать файл `.env.local` в корне проекта:

```env
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

Ключи берутся из Supabase Dashboard → Project Settings → API.

### Запуск

```bash
npm run dev     # http://localhost:5173
npm run build   # production build → dist/
npm run lint    # ESLint check
```

## Pipeline эмбеддингов

Эмбеддинги считаются оффлайн Python-скриптом и записываются в БД через service-role ключ.

### Установка

```bash
python -m venv .venv && .venv/Scripts/activate  # Windows
pip install -r scripts/embeddings/requirements.txt
```

В `.env.local` добавить (помимо `VITE_*` ключей):

```env
SUPABASE_SERVICE_ROLE_KEY=eyJ...
GITHUB_TOKEN=github_pat_...  # fine-grained PAT с Account → Models → Read-only
```

### Пересчёт эмбеддингов

```bash
python scripts/embeddings/compute_embeddings.py
```

Скрипт читает все профили с `onboarding_completed=true`, для каждого считает `intent_embedding` (что хочет) и `expertise_embedding` (что умеет) моделью `multilingual-e5-small`, и записывает оба вектора в `public.profiles`.

### Оценка качества

```bash
python scripts/embeddings/evaluate.py
```

Сравнивает rule-based и AI-ранжирование на всех menti × mentor парах. Релевантность каждой пары оценивает LLM (`openai/gpt-4o-mini` через GitHub Models, бесплатно). Вердикты кэшируются в `judge_cache.json` — повторные запуски не палят токены. Метрики: Precision@5, NDCG@5, Hit@1.

## Деплой

### Frontend (Vercel)

1. Подключить репозиторий в Vercel.
2. Build command: `npm run build`
3. Output directory: `dist`
4. Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

### Edge Function

```bash
npx supabase functions deploy delete-my-account --project-ref <project-ref>
```

В Supabase Dashboard → Edge Functions → Secrets добавить:

```
SUPABASE_SERVICE_ROLE_KEY = <service_role key>
```

Переменные `SUPABASE_URL` и `SUPABASE_ANON_KEY` предоставляются Supabase автоматически.

## База данных

Основные таблицы:

- `profiles` — профили пользователей с `onboarding_completed boolean`, `intent_embedding vector(384)`, `expertise_embedding vector(384)` и HNSW-индексами на cosine
- `swipes` — действия like/pass с `UNIQUE(from_user_id, to_user_id)`
- `matches` — взаимные мэтчи с уникальным индексом пары через `LEAST/GREATEST`

RPC:

- `api_get_feed` — классическая выдача с hard-фильтрами формата и срока
- `api_get_feed_v2` / `api_get_feed_v2_asymmetric` — AI-выдача с асимметричным cosine, `SECURITY DEFINER`. Бросает `embedding_missing`, если у caller'а нет нужного эмбеддинга
- `api_submit_swipe` — атомарный свайп + создание мэтча, `SECURITY DEFINER`. Прямой insert в `matches` заблокирован RLS
- `api_get_profile` — полный профиль доступен только для мэтча

## Улучшения относительно базового MVP

| # | Описание |
|---|---|
| P2 — availability | Убран hardcoded `availability: 0`. Добавлено поле «Часов в неделю» в шаге 2 онбординга. |
| P3 — параллельная загрузка | `MatchesPage` загружает профили параллельно (`getProfilesBatch`), а не по очереди. Это по-прежнему отдельный RPC-вызов на каждый профиль. |
| P5 — enum UI mapping | `format` и `urgency` отображаются через централизованный mapping-слой (`ui.js` / `profileEnums.js`). |
| F1 — фильтры ленты | Hard-фильтры формата и срока сотрудничества в RPC, формат остаётся и в скоринге с весом 10. |
| AI-модуль | pgvector + `intent_embedding` / `expertise_embedding`, асимметричный матчинг intent ↔ expertise, тумблер «Классический / AI» в UI. |
| Метрики | Precision@5 / NDCG@5 / Hit@1 через LLM-as-a-judge (GitHub Models, бесплатно). |

## Известные ограничения

| Ограничение | Детали |
|---|---|
| Лента: ограничена выборка | Первые N профилей по `created_at desc` (по умолчанию 30). Следующие страницы не подгружаются, кнопка «Обновить ленту» запрашивает выборку заново. |
| Нет чата | Мэтчи отображаются в виде списка с ссылкой на профиль. Общение — вне приложения. |
| Ранжирование на клиенте (rule) | Классический скоринг считается на клиенте после получения фида; при большой базе требует серверного кэширования. AI-режим уже считается в БД. |
| Нет автотестов | Проверка корректности — только через ручной smoke-тест сценариев. |
| Только русский UI | Локализация и тумблер RU/EN запланированы как roadmap-фича. AI-модель `multilingual-e5-small` сама по себе работает с любыми языками профилей. |
| Эмбеддинги пересчитываются вручную | После редактирования профиля `intent`/`expertise` эмбеддинги становятся неконсистентными до следующего запуска `compute_embeddings.py`. Автоматический trigger вне MVP. |
| Холодный старт | У пользователя без `bio`/`request` нет эмбеддинга — AI-режим отдаёт `embedding_missing`, UI сообщает, что AI-подбор ещё не готов, и предлагает обычный. |
