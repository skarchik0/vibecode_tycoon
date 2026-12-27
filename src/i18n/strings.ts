import type { Lang } from '../game/platform/yandexSdk';

export const BOSS_YELL_KEYS = [
  'yell.where_prod',
  'yell.ship_it',
  'yell.fix_bugs',
  'yell.deadline',
  'yell.censored',
] as const;

const RU: Record<string, string> = {
  // Common / Terms
  'app.title': 'ВайбКод Тайкун',
  'hud.income_per_sec': 'ДОХОД/С',
  'hud.startup': 'СТАРТАП',
  'hud.ai_service': 'ИИ-СЕРВИС',
  'hud.tech_debt': 'БАГ',
  'hud.bugs': 'БАГИ',
  'hud.model': 'МОДЕЛЬ',
  'hud.crunch': 'КРАНЧ',
  'hud.crunch_active': 'КРАНЧ x{mult}!',
  'hud.crunch_hint': 'Кликай по ноуту!',
  'hud.goal_label': 'ЦЕЛЬ',
  'hud.goal_reward': '+${reward}',
  'hud.yell_btn': 'ОРАТЬ!',
  'hud.yell_all_btn': 'НАГОНЯЙ!',
  'hud.yell_ready': 'ВСЕМ!',
  'hud.yell_video': 'КД ЗА ВИДЕО',
  'hud.shop_btn': 'МАГАЗИН',
  'hud.crisis_badge': 'КРИЗИС!',
  'hud.opportunity_badge': 'ИНВЕСТОР!',
  'hud.mute': 'Звук',
  ...(import.meta.env.DEV ? { 'hud.dev': 'DEV' } : {}),
  'hud.boost_income': 'ДОХОД x{mult}',
  'hud.boost_speed': 'СКОРОСТЬ x{mult}',
  'hud.penalty_slow': 'ЛАГИ -{pct}%',
  'hud.tap_laptop_tip': 'Тапай по ноутбуку на столе!',
  'unit.sec': 'с',
  'shop.close_label': 'Закрыть',
  'hint.click_laptop': 'КЛИК!',
  'hint.scold_worker': 'НАГОНЯЙ!',

  // Achievements / wall trophies
  'ach.unlocked': 'КУБОК: {name}!',
  'ach.first_1k': 'Первый $1K',
  'ach.releases_10': '10 релизов',
  'ach.yells_10': '10 нагоняев',
  'ach.bugs_100': '100 жуков',
  'ach.top_model': 'Топ-модель',

  // Boss yells (strictly censored, short & punchy)
  'yell.where_prod': 'ГДЕ ПРОД?!',
  'yell.ship_it': 'ДЕПЛОЙ!',
  'yell.fix_bugs': 'ФИКСИ БАГИ!',
  'yell.deadline': 'ДЕДЛАЙН!',
  'yell.censored': '!@#$%',

  // Floating texts
  'float.crit': 'КРИТ x{mult}!',
  'float.glitch': 'ГЛЮК! +БАГ',
  'float.release': 'РЕЛИЗ! +${cash}',
  'float.boost': 'БУСТ x2.5',
  'float.burnout': 'ВЫГОРАНИЕ (ПАУЗА)',
  'float.fired': 'УВОЛЕН!',
  'float.bug_fixed': 'БАГ ФИКС +${cash}',
  'float.bonus': 'БОНУС +${cash}',
  'float.crunch': 'КРАНЧ x{mult}!',
  'float.refactor': 'КОД ЧИСТ!',
  'float.ipo': 'КОМПАНИЯ ПРОДАНА!',
  'float.event_win': 'ПРОД СПАСЁН!',
  'float.event_fail': 'СБОЙ СЕРВЕРА!',
  'float.investor_win': 'ИНВЕСТИЦИИ +${cash}',

  // Worker states
  'worker.state.coding': 'КОДИТ',
  'worker.state.slacking': 'АФК',
  'worker.state.boosted': 'ТУРБО x2.5',
  'worker.state.burnout': 'ВЫГОРАНИЕ (ПАУЗА)',
  'worker.stress': 'Стресс',
  'worker.scold_btn': 'ВЗБОДРИТЬ',
  'worker.fire_btn': 'УВОЛИТЬ',

  // Mini-quests
  'quest.clicks_15': 'Сделай {target} кликов',
  'quest.scold_afk_2': 'Взбодри АФК {target}x',
  'quest.squash_bugs_3': 'Закрой {target} бага',
  'quest.release_2': 'Зарелизь {target} стартапа',
  'quest.buy_upgrade_1': 'Купи апгрейд',

  // Shop tabs & common
  'shop.title': 'МАГАЗИН СТАРТАПА',
  'shop.close': '✕',
  'shop.tab.models': 'Модели',
  'shop.tab.team': 'Команда',
  'shop.tab.projects': 'Проекты',
  'shop.tab.office': 'Офис',
  'shop.tab.ipo': 'Продажа',
  'shop.buy': 'КУПИТЬ',
  'shop.select': 'ВЫБРАТЬ',
  'shop.active': 'АКТИВНА',
  'shop.owned': 'КУПЛЕНО',
  'shop.move': 'ПЕРЕЕХАТЬ',
  'shop.current_office': 'ТЕКУЩИЙ',
  'shop.hire': 'НАНЯТЬ',
  'shop.no_desks': 'НЕТ СТОЛОВ',
  'shop.desks_count': 'Столы: {used}/{unlocked} (макс. {max})',
  'shop.buy_desk': 'КУПИТЬ СТОЛ',
  'shop.desks_maxed': 'ВСЕ СТОЛЫ КУПЛЕНЫ',
  'shop.hired_list': 'В ОФИСЕ ({count})',
  'shop.no_workers': 'Пока пусто — найми первого вайбкодера!',
  'shop.model_stats': '+{click} клик · крит x5 ({crit}%) · x{mult} доход',
  'shop.worker_stats': '+{cps} кода/с · АФК {slack}%',
  'shop.projects_total': 'Активных стартапов: {count} · ДОХОД/С: +${mrr}/с',
  'shop.projects_empty': 'Релизь стартапы кликами по ноуту — они приносят пассивный ДОХОД/С.',
  'shop.project_life': 'Удержание',
  'shop.office_upgrades': 'УЛУЧШЕНИЯ ОФИСА',
  'shop.office_relocate': 'ПЕРЕЕЗД В НОВЫЙ ОФИС',
  'shop.office_desks': 'до {max} столов',
  'shop.refactor_title': 'РЕФАКТОРИНГ',
  'shop.refactor_desc': 'Сбрасывает накопленные баги ({debt}) и чистит офис.',
  'shop.refactor_btn': 'РЕФАКТОРИНГ',
  'shop.refactor_clean': 'БАГОВ НЕТ',
  'shop.bonus_speed': '+{pct}% к коду',
  'shop.bonus_burnout': '-{pct}% выгорание',
  'shop.bonus_price': '+{pct}% к доходу',

  // Company Sale (formerly IPO) tab
  'ipo.title': 'ПРОДАЖА КОМПАНИИ',
  'ipo.desc': 'Продай свою компанию, получи золотые акции и вечный множитель дохода для нового старта!',
  'ipo.run_earned': 'Заработано компанией',
  'ipo.current_shares': 'Золотые акции',
  'ipo.new_shares': 'Получишь за продажу',
  'ipo.mult_preview': 'Множитель дохода',
  'ipo.min_hint': 'Заработай от ${min}, чтобы продать компанию.',
  'ipo.btn': 'ПРОДАТЬ КОМПАНИЮ',
  'ipo.confirm_title': 'Точно продаём компанию?',
  'ipo.confirm_desc': 'Деньги, офис, модели и команда сбросятся, но множитель x{nextMult} останется навсегда!',
  'ipo.confirm_yes': 'ДА, ПРОДАТЬ!',
  'ipo.confirm_no': 'ОТМЕНА',

  // Modals
  'modal.offline.title': 'ОФФЛАЙН-ДОХОД',
  'modal.offline.desc': 'Пока тебя не было ({time}), твои стартапы накрутили выручку!',
  'modal.offline.claim': 'ЗАБРАТЬ',
  'modal.offline.double': '×2 ЗА ВИДЕО',
  'modal.corner.title': 'РЕЛИЗ ГОТОВ!',
  'modal.corner.desc': 'Стартап «{name}» почти собран. Как выкатываем в прод?',
  'modal.corner.ship_buggy': 'РЕЛИЗ С БАГАМИ',
  'modal.corner.ship_buggy_sub': '+${cash} сразу · +{debt} баг',
  'modal.corner.polish': 'ДОПИЛИТЬ',
  'modal.corner.polish_sub': '+${mrr}/с к доходу навсегда',
  'modal.event.progress': 'Прогресс: {done}/{req}',
  'modal.event.time_left': 'Осталось: {sec}с',
  'modal.event.tap_fix': 'ЧИНИТЬ!',
  'modal.event.catch_drone': 'ПОЙМАТЬ ДРОНА!',
  'modal.event.switch_local': 'НА ЛОКАЛКУ',
  'modal.event.rewarded_fix': 'ПОЧИНИТЬ ЗА ВИДЕО',
  'modal.event.rewarded_investor': '×3 БОНУС ЗА ВИДЕО',
  'modal.event.minimize': 'В ОФИС',

  // Dev panel (strictly DEV builds only)
  ...(import.meta.env.DEV
    ? {
        'dev.title': 'DEV ПАНЕЛЬ',
        'dev.add_money': '+$1M',
        'dev.speed_1x': 'Скорость 1x',
        'dev.speed_10x': 'Скорость 10x',
        'dev.spawn_bug': '+Баг',
        'dev.ev_prod': 'Прод упал',
        'dev.ev_429': 'Лимит 429',
        'dev.ev_drone': 'Инвестор',
        'dev.wipe': 'Сбросить сейв',
      }
    : {}),

  // Models (parody names, zero real AI brands)
  'models.notepad_01.name': 'Блокнот 0.1',
  'models.notepad_01.desc': 'Кодишь руками с автодополнением из 2005 года.',
  'models.local_3b.name': 'Локалка 3B',
  'models.local_3b.desc': 'Шумит кулером, но работает без лимитов API.',
  'models.chatpt_35_bro.name': 'Чат-Бро 3.5',
  'models.chatpt_35_bro.desc': 'Уверенно советует, иногда выдумывает библиотеки.',
  'models.deepdive_r1.name': 'ДипДайв R1',
  'models.deepdive_r1.desc': 'Долго думает, зато пишет хитрые алгоритмы.',
  'models.clodd_sonnet_37.name': 'Клодд Стихоплёт 3.7',
  'models.clodd_sonnet_37.desc': 'Аккуратный код и вежливые комментарии.',
  'models.geminy_flash_ultra.name': 'Джем-Молния Ультра',
  'models.geminy_flash_ultra.desc': 'Молниеносный контекст на миллион строк.',
  'models.grog_4_o3.name': 'Грог-4 Турбо',
  'models.grog_4_o3.desc': 'Дерзкий гений для вирусных стартапов.',
  'models.cursor_vibe_max.name': 'Вайб-Кодер Макс',
  'models.cursor_vibe_max.desc': 'Сам правит весь проект за один клик.',
  'models.singularity_5_agi.name': 'Сингулярность 5.0',
  'models.singularity_5_agi.desc': 'Пишет стартапы быстрее, чем ты моргаешь.',

  // Workers
  'workers.junior.role': 'Джун-стажёр',
  'workers.junior.perk': 'Дёшев, но любит залипать в АФК',
  'workers.senior_cursor.role': 'Сеньор-вайбкодер',
  'workers.senior_cursor.perk': 'Много кода и мало багов',
  'workers.rust_rewriter.role': 'Переписчик на Раст',
  'workers.rust_rewriter.perk': 'Стартапы дольше держат доход',
  'workers.qa_architect.role': 'QA-щит',
  'workers.qa_architect.perk': 'Режет шанс глюков и багов',
  'workers.teamlead_megaphone.role': 'Тимлид с мегафоном',
  'workers.teamlead_megaphone.perk': 'Сам будит соседей в АФК',

  // Offices & upgrades
  'offices.khrushchyovka_garage.name': 'Гараж-стартап',
  'offices.khrushchyovka_garage.desc': 'Тесно, но аренда нулевая.',
  'offices.khrushchyovka_garage.upgrades.server_rack.name': 'Б/У серверная стойка',
  'offices.khrushchyovka_garage.upgrades.server_rack.desc': 'Ускоряет сборку всех стартапов.',
  'offices.khrushchyovka_garage.upgrades.comfort.name': 'Чайник и кофе',
  'offices.khrushchyovka_garage.upgrades.comfort.desc': 'Снижает стресс и выгорание.',
  'offices.khrushchyovka_garage.upgrades.decor.name': 'Мемный постер',
  'offices.khrushchyovka_garage.upgrades.decor.desc': 'Повышает ценник стартапов.',

  'offices.coworking_smoothie.name': 'Коворкинг со смузи',
  'offices.coworking_smoothie.desc': 'Светлый зал и 6 мест для команды.',
  'offices.coworking_smoothie.upgrades.server_rack.name': 'Облачная стойка',
  'offices.coworking_smoothie.upgrades.server_rack.desc': 'Бодрый деплой без очередей.',
  'offices.coworking_smoothie.upgrades.comfort.name': 'Пуфы для отдыха',
  'offices.coworking_smoothie.upgrades.comfort.desc': 'Команда быстрее отходит от стресса.',
  'offices.coworking_smoothie.upgrades.decor.name': 'Неоновая вывеска',
  'offices.coworking_smoothie.upgrades.decor.desc': 'Инвесторы верят в наш хайп.',

  'offices.bc_openspace.name': 'Опенспейс в БЦ',
  'offices.bc_openspace.desc': 'Серьёзный этаж на 12 столов.',
  'offices.bc_openspace.upgrades.server_rack.name': 'Стойка нейро-нод',
  'offices.bc_openspace.upgrades.server_rack.desc': 'Мощный прирост скорости кода.',
  'offices.bc_openspace.upgrades.comfort.name': 'Эспрессо-бар',
  'offices.bc_openspace.upgrades.comfort.desc': 'Бодрость без лишнего стресса.',
  'offices.bc_openspace.upgrades.decor.name': 'Кубок единорога',
  'offices.bc_openspace.upgrades.decor.desc': 'Жирный буст к цене релизов.',

  'offices.silicon_tower_penthouse.name': 'Пентхаус Башни',
  'offices.silicon_tower_penthouse.desc': 'Панорамные окна и 18 рабочих мест.',
  'offices.silicon_tower_penthouse.upgrades.server_rack.name': 'GPU-кластер',
  'offices.silicon_tower_penthouse.upgrades.server_rack.desc': 'Турбо-ускорение всей команды.',
  'offices.silicon_tower_penthouse.upgrades.comfort.name': 'Капсулы отдыха',
  'offices.silicon_tower_penthouse.upgrades.comfort.desc': 'Мощная защита от выгорания.',
  'offices.silicon_tower_penthouse.upgrades.decor.name': 'Золотой сервер',
  'offices.silicon_tower_penthouse.upgrades.decor.desc': 'Поднимает доходность стартапов.',

  'offices.orbital_datacenter.name': 'Орбитальный ЦОД',
  'offices.orbital_datacenter.desc': 'Космический масштаб и 20 столов.',
  'offices.orbital_datacenter.upgrades.server_rack.name': 'Квантовая стойка',
  'offices.orbital_datacenter.upgrades.server_rack.desc': 'Удваивает базовый темп кода.',
  'offices.orbital_datacenter.upgrades.comfort.name': 'Зона невесомости',
  'offices.orbital_datacenter.upgrades.comfort.desc': 'Максимальный антистресс.',
  'offices.orbital_datacenter.upgrades.decor.name': 'Монолит ИИ',
  'offices.orbital_datacenter.upgrades.decor.desc': 'Космический множитель выручки.',

  // Projects (witty startup irony)
  'projects.starter_saas.name': 'Обёртка над API',
  'projects.starter_saas.tagline': 'Три кнопки, а выглядит как миллион.',
  'projects.tinder_lost_socks.name': 'Тиндер для носков',
  'projects.tinder_lost_socks.tagline': 'Находит пару пропавшему носку после стирки.',
  'projects.neuro_deadline_excuse.name': 'Нейро-отмазка от дедлайна',
  'projects.neuro_deadline_excuse.tagline': 'Генерит 100 причин, почему релиз завтра.',
  'projects.api_wrapper_wrapper.name': 'Обёртка над API',
  'projects.api_wrapper_wrapper.tagline': 'Тонкий слой кнопок поверх чужой нейронки.',
  'projects.ai_fridge_critic.name': 'Критик холодильника',
  'projects.ai_fridge_critic.tagline': 'Осуждает твои ночные перекусы по фото.',
  'projects.saas_tracker_saas.name': 'Трекер подписок',
  'projects.saas_tracker_saas.tagline': 'Подписка, которая считает твои подписки.',
  'projects.cat_meows_translator.name': 'Переводчик с кошачьего',
  'projects.cat_meows_translator.tagline': 'Спойлер: кот снова просит еды.',
  'projects.ai_coffee_sommelier.name': 'Рандомайзер обеда',
  'projects.ai_coffee_sommelier.tagline': 'Решает за команду, что заказать сегодня.',
  'projects.passive_aggressive_emails.name': 'Бот-спорщик с поддержкой',
  'projects.passive_aggressive_emails.tagline': 'Вежливо выбивает возврат за 3 минуты.',
  'projects.blockchain_to_ai_renamer.name': 'Парсер скидок на лапшу',
  'projects.blockchain_to_ai_renamer.tagline': 'Спасает бюджет начинающего фаундера.',
  'projects.standup_bot_impersonator.name': 'Автоответчик для созвонов',
  'projects.standup_bot_impersonator.tagline': 'Кивает в камеру и говорит «работаю над фиксом».',
  'projects.spaghetti_to_rust_transpiler.name': 'Компрессор голосовых',
  'projects.spaghetti_to_rust_transpiler.tagline': 'Сжимает 7 минут аудио в два слова.',
  'projects.ai_horoscope_for_stocks.name': 'Гороскоп для графиков',
  'projects.ai_horoscope_for_stocks.tagline': 'Точность 50/50, зато красиво мигает.',
  'projects.prompt_engineering_university.name': 'Генератор умных вопросов',
  'projects.prompt_engineering_university.tagline': 'Помогает выглядеть гением на планерке.',
  'projects.gpu_heater_for_winter.name': 'Обогреватель на GPU',
  'projects.gpu_heater_for_winter.tagline': 'Греет офис, пока рендерит стартапы.',
  'projects.ai_linkedin_cringe_gen.name': 'Синтезатор отчётов',
  'projects.ai_linkedin_cringe_gen.tagline': 'Делает 20 слайдов из одного графика.',
  'projects.infinite_pitch_deck_maker.name': 'Генератор питч-деков',
  'projects.infinite_pitch_deck_maker.tagline': 'Рисует ракету на слайде «Планы на год».',
  'projects.synthetic_user_buyers.name': 'Детектор прокрастинации',
  'projects.synthetic_user_buyers.tagline': 'Пиликает, когда открываешь лишнюю вкладку.',
  'projects.agi_monopoly_os.name': 'Монополия OS 9000',
  'projects.agi_monopoly_os.tagline': 'Финальный ИИ-сервис для захвата рынка.',

  // Events
  'events.prod_down.title': 'ПРОД УПАЛ!',
  'events.prod_down.desc': 'Сервер дымится и тормозит разработку! Тапай по серверу или жми кнопку починки!',
  'events.prod_down.hint': 'Кликай по серверу ({done}/{req})',
  'events.rate_limit_429.title': 'ЛИМИТ API 429',
  'events.rate_limit_429.desc': 'Облачный API упёрся в лимит! Переключись на локалку или сбей ошибку кликами.',
  'events.rate_limit_429.hint': 'Сбей лимит ({done}/{req})',
  'events.investor_drone.title': 'ИНВЕСТОР НА СВЯЗИ!',
  'events.investor_drone.desc': 'Прилетел дрон с чеком! Успей кликнуть — получишь кэш и ускорение дохода!',
  'events.investor_drone.hint': 'Тапни по дрону!',
};

const EN: Record<string, string> = {
  // Common / Terms
  'app.title': 'VibeCode Tycoon',
  'hud.income_per_sec': 'INCOME/S',
  'hud.startup': 'AI STARTUP',
  'hud.ai_service': 'AI SERVICE',
  'hud.tech_debt': 'TECH DEBT',
  'hud.bugs': 'BUGS',
  'hud.model': 'MODEL',
  'hud.crunch': 'CRUNCH',
  'hud.crunch_active': 'CRUNCH x{mult}!',
  'hud.crunch_hint': 'Tap the laptop!',
  'hud.goal_label': 'GOAL',
  'hud.goal_reward': '+${reward}',
  'hud.yell_btn': 'YELL!',
  'hud.yell_all_btn': 'PEP TALK!',
  'hud.yell_ready': 'ALL!',
  'hud.yell_video': 'SKIP CD',
  'hud.shop_btn': 'SHOP',
  'hud.crisis_badge': 'CRISIS!',
  'hud.opportunity_badge': 'INVESTOR!',
  'hud.mute': 'Sound',
  ...(import.meta.env.DEV ? { 'hud.dev': 'DEV' } : {}),
  'hud.boost_income': 'INCOME x{mult}',
  'hud.boost_speed': 'SPEED x{mult}',
  'hud.penalty_slow': 'LAG -{pct}%',
  'hud.tap_laptop_tip': 'Tap the laptop on your desk!',
  'unit.sec': 's',
  'shop.close_label': 'Close',
  'hint.click_laptop': 'CLICK!',
  'hint.scold_worker': 'WAKE UP!',

  // Achievements / wall trophies
  'ach.unlocked': 'TROPHY: {name}!',
  'ach.first_1k': 'First $1K',
  'ach.releases_10': '10 Releases',
  'ach.yells_10': '10 Pep Talks',
  'ach.bugs_100': '100 Bugs',
  'ach.top_model': 'Top Model',

  // Boss yells
  'yell.where_prod': "WHERE'S PROD?!",
  'yell.ship_it': 'SHIP IT!',
  'yell.fix_bugs': 'FIX BUGS!',
  'yell.deadline': 'DEADLINE!',
  'yell.censored': '!@#$%',

  // Floating texts
  'float.crit': 'CRIT x{mult}!',
  'float.glitch': 'GLITCH! +TECH DEBT',
  'float.release': 'SHIPPED! +${cash}',
  'float.boost': 'BOOST x2.5',
  'float.burnout': 'BURNOUT (BREAK)',
  'float.fired': 'FIRED!',
  'float.bug_fixed': 'BUG SQUASHED +${cash}',
  'float.bonus': 'BONUS +${cash}',
  'float.crunch': 'CRUNCH x{mult}!',
  'float.refactor': 'CLEAN CODE!',
  'float.ipo': 'COMPANY SOLD!',
  'float.event_win': 'PROD SAVED!',
  'float.event_fail': 'SERVER OUTAGE!',
  'float.investor_win': 'FUNDED +${cash}',

  // Worker states
  'worker.state.coding': 'CODING',
  'worker.state.slacking': 'AFK',
  'worker.state.boosted': 'TURBO x2.5',
  'worker.state.burnout': 'BURNOUT (BREAK)',
  'worker.stress': 'Stress',
  'worker.scold_btn': 'WAKE UP',
  'worker.fire_btn': 'FIRE',

  // Mini-quests
  'quest.clicks_15': 'Tap laptop {target}x',
  'quest.scold_afk_2': 'Wake {target} AFK devs',
  'quest.squash_bugs_3': 'Squash {target} bugs',
  'quest.release_2': 'Ship {target} startups',
  'quest.buy_upgrade_1': 'Buy an upgrade',

  // Shop tabs & common
  'shop.title': 'STARTUP SHOP',
  'shop.close': '✕',
  'shop.tab.models': 'Models',
  'shop.tab.team': 'Team',
  'shop.tab.projects': 'Startups',
  'shop.tab.office': 'Office',
  'shop.tab.ipo': 'Sell',
  'shop.buy': 'BUY',
  'shop.select': 'EQUIP',
  'shop.active': 'ACTIVE',
  'shop.owned': 'OWNED',
  'shop.move': 'MOVE IN',
  'shop.current_office': 'CURRENT',
  'shop.hire': 'HIRE',
  'shop.no_desks': 'NO DESKS',
  'shop.desks_count': 'Desks: {used}/{unlocked} (max {max})',
  'shop.buy_desk': 'BUY DESK',
  'shop.desks_maxed': 'ALL DESKS UNLOCKED',
  'shop.hired_list': 'ON FLOOR ({count})',
  'shop.no_workers': 'Empty floor — hire your first vibecoder!',
  'shop.model_stats': '+{click} tap · crit x5 ({crit}%) · x{mult} income',
  'shop.worker_stats': '+{cps} code/s · AFK {slack}%',
  'shop.projects_total': 'Live startups: {count} · INCOME/S: +${mrr}/s',
  'shop.projects_empty': 'Ship AI startups from your laptop to stack passive INCOME/S.',
  'shop.project_life': 'Retention',
  'shop.office_upgrades': 'OFFICE UPGRADES',
  'shop.office_relocate': 'UPGRADE OFFICE',
  'shop.office_desks': 'up to {max} desks',
  'shop.refactor_title': 'REFACTOR',
  'shop.refactor_desc': 'Clears tech debt ({debt}) and wipes active office bugs.',
  'shop.refactor_btn': 'REFACTOR',
  'shop.refactor_clean': 'ZERO TECH DEBT',
  'shop.bonus_speed': '+{pct}% code speed',
  'shop.bonus_burnout': '-{pct}% burnout',
  'shop.bonus_price': '+{pct}% payout',

  // Company Sale (formerly IPO) tab
  'ipo.title': 'SELL COMPANY',
  'ipo.desc': 'Sell your company for golden shares and a permanent income multiplier for your next start!',
  'ipo.run_earned': 'Company revenue',
  'ipo.current_shares': 'Golden shares',
  'ipo.new_shares': 'Shares on sale',
  'ipo.mult_preview': 'Income multiplier',
  'ipo.min_hint': 'Earn at least ${min} to sell your company.',
  'ipo.btn': 'SELL COMPANY',
  'ipo.confirm_title': 'Sell your company?',
  'ipo.confirm_desc': 'Cash, office, models, and team reset — but your x{nextMult} multiplier stays forever!',
  'ipo.confirm_yes': 'YES, SELL!',
  'ipo.confirm_no': 'CANCEL',

  // Modals
  'modal.offline.title': 'OFFLINE INCOME',
  'modal.offline.desc': 'While you were away ({time}), your startups kept earning!',
  'modal.offline.claim': 'COLLECT',
  'modal.offline.double': '×2 WATCH AD',
  'modal.corner.title': 'RELEASE READY!',
  'modal.corner.desc': '"{name}" is ready to deploy. How do we ship it?',
  'modal.corner.ship_buggy': 'SHIP WITH BUGS',
  'modal.corner.ship_buggy_sub': '+${cash} instant · +{debt} tech debt',
  'modal.corner.polish': 'POLISH IT',
  'modal.corner.polish_sub': '+${mrr}/s permanent income boost',
  'modal.event.progress': 'Progress: {done}/{req}',
  'modal.event.time_left': 'Time left: {sec}s',
  'modal.event.tap_fix': 'FIX NOW!',
  'modal.event.catch_drone': 'CATCH DRONE!',
  'modal.event.switch_local': 'USE LOCAL MODEL',
  'modal.event.rewarded_fix': 'INSTANT FIX (AD)',
  'modal.event.rewarded_investor': '×3 DEAL (AD)',
  'modal.event.minimize': 'BACK TO OFFICE',

  // Dev panel (strictly DEV builds only)
  ...(import.meta.env.DEV
    ? {
        'dev.title': 'DEV TOOLS',
        'dev.add_money': '+$1M',
        'dev.speed_1x': 'Speed 1x',
        'dev.speed_10x': 'Speed 10x',
        'dev.spawn_bug': '+Bug',
        'dev.ev_prod': 'Prod Down',
        'dev.ev_429': 'Limit 429',
        'dev.ev_drone': 'Investor',
        'dev.wipe': 'Wipe Save',
      }
    : {}),

  // Models (parody names, zero real AI brands)
  'models.notepad_01.name': 'Notepad 0.1',
  'models.notepad_01.desc': 'Pure manual typing with 2005 autocomplete.',
  'models.local_3b.name': 'LocalBox 3B',
  'models.local_3b.desc': 'Loud fans, zero cloud rate limits.',
  'models.chatpt_35_bro.name': 'ChatBro 3.5',
  'models.chatpt_35_bro.desc': 'Super confident, sometimes invents packages.',
  'models.deepdive_r1.name': 'DeepDive R1',
  'models.deepdive_r1.desc': 'Thinks deeply, writes clever logic.',
  'models.clodd_sonnet_37.name': 'Clodd Poet 3.7',
  'models.clodd_sonnet_37.desc': 'Clean code with polite comments.',
  'models.geminy_flash_ultra.name': 'GemFlash Ultra',
  'models.geminy_flash_ultra.desc': 'Blazing fast million-line context.',
  'models.grog_4_o3.name': 'Grog-4 Turbo',
  'models.grog_4_o3.desc': 'Bold engine built for viral launches.',
  'models.cursor_vibe_max.name': 'VibeIDE Max',
  'models.cursor_vibe_max.desc': 'Rewrites the whole repo in one tap.',
  'models.singularity_5_agi.name': 'Singularity 5.0',
  'models.singularity_5_agi.desc': 'Ships startups faster than you blink.',

  // Workers
  'workers.junior.role': 'Junior Intern',
  'workers.junior.perk': 'Cheap, tends to go AFK often',
  'workers.senior_cursor.role': 'Senior VibeCoder',
  'workers.senior_cursor.perk': 'High output, low bug rate',
  'workers.rust_rewriter.role': 'Crab Rewriter',
  'workers.rust_rewriter.perk': 'Startups keep income 2x longer',
  'workers.qa_architect.role': 'QA Shield',
  'workers.qa_architect.perk': 'Cuts glitches & tech debt',
  'workers.teamlead_megaphone.role': 'Megaphone Lead',
  'workers.teamlead_megaphone.perk': 'Auto-wakes nearby AFK devs',

  // Offices & upgrades
  'offices.khrushchyovka_garage.name': 'Garage Startup',
  'offices.khrushchyovka_garage.desc': 'Cramped, but rent is zero.',
  'offices.khrushchyovka_garage.upgrades.server_rack.name': 'Used Server Rack',
  'offices.khrushchyovka_garage.upgrades.server_rack.desc': 'Speeds up all coding.',
  'offices.khrushchyovka_garage.upgrades.comfort.name': 'Kettle & Coffee',
  'offices.khrushchyovka_garage.upgrades.comfort.desc': 'Reduces team stress and burnout.',
  'offices.khrushchyovka_garage.upgrades.decor.name': 'Meme Poster',
  'offices.khrushchyovka_garage.upgrades.decor.desc': 'Boosts startup launch payouts.',

  'offices.coworking_smoothie.name': 'Smoothie Coworking',
  'offices.coworking_smoothie.desc': 'Bright hall with room for 6 desks.',
  'offices.coworking_smoothie.upgrades.server_rack.name': 'Cloud Rack',
  'offices.coworking_smoothie.upgrades.server_rack.desc': 'Fast builds with zero queue.',
  'offices.coworking_smoothie.upgrades.comfort.name': 'Chill Beanbags',
  'offices.coworking_smoothie.upgrades.comfort.desc': 'Faster stress recovery.',
  'offices.coworking_smoothie.upgrades.decor.name': 'Neon Sign',
  'offices.coworking_smoothie.upgrades.decor.desc': 'Makes investors open their wallets.',

  'offices.bc_openspace.name': 'Downtown Open-Space',
  'offices.bc_openspace.desc': 'Serious tech floor for 12 desks.',
  'offices.bc_openspace.upgrades.server_rack.name': 'Neural Node Rack',
  'offices.bc_openspace.upgrades.server_rack.desc': 'Big jump in team code speed.',
  'offices.bc_openspace.upgrades.comfort.name': 'Espresso Bar',
  'offices.bc_openspace.upgrades.comfort.desc': 'Keeps energy high and burnout low.',
  'offices.bc_openspace.upgrades.decor.name': 'Unicorn Trophy',
  'offices.bc_openspace.upgrades.decor.desc': 'Major boost to startup revenue.',

  'offices.silicon_tower_penthouse.name': 'Tower Penthouse',
  'offices.silicon_tower_penthouse.desc': 'Skyline view with 18 desks.',
  'offices.silicon_tower_penthouse.upgrades.server_rack.name': 'GPU Cluster',
  'offices.silicon_tower_penthouse.upgrades.server_rack.desc': 'Turbocharges every developer.',
  'offices.silicon_tower_penthouse.upgrades.comfort.name': 'Rest Pods',
  'offices.silicon_tower_penthouse.upgrades.comfort.desc': 'Heavy protection against burnout.',
  'offices.silicon_tower_penthouse.upgrades.decor.name': 'Golden Server',
  'offices.silicon_tower_penthouse.upgrades.decor.desc': 'Huge startup valuation boost.',

  'offices.orbital_datacenter.name': 'Orbital Datacenter',
  'offices.orbital_datacenter.desc': 'Zero-G headquarters with 20 desks.',
  'offices.orbital_datacenter.upgrades.server_rack.name': 'Quantum Rack',
  'offices.orbital_datacenter.upgrades.server_rack.desc': 'Doubles base team coding speed.',
  'offices.orbital_datacenter.upgrades.comfort.name': 'Zero-G Lounge',
  'offices.orbital_datacenter.upgrades.comfort.desc': 'Ultimate anti-stress comfort.',
  'offices.orbital_datacenter.upgrades.decor.name': 'AI Monolith',
  'offices.orbital_datacenter.upgrades.decor.desc': 'Cosmic boost to all startup payouts.',

  // Projects
  'projects.starter_saas.name': 'API Wrapper Pro',
  'projects.starter_saas.tagline': 'Three buttons that look like a million bucks.',
  'projects.tinder_lost_socks.name': 'Tinder for Lost Socks',
  'projects.tinder_lost_socks.tagline': 'Reunites single socks after laundry day.',
  'projects.neuro_deadline_excuse.name': 'Deadline Excuse AI',
  'projects.neuro_deadline_excuse.tagline': 'Generates 100 reasons why prod ships tomorrow.',
  'projects.api_wrapper_wrapper.name': 'API Wrapper Pro',
  'projects.api_wrapper_wrapper.tagline': 'A shiny UI wrapped over someone else’s API.',
  'projects.ai_fridge_critic.name': 'Fridge Critic AI',
  'projects.ai_fridge_critic.tagline': 'Roasts your midnight snacks from one photo.',
  'projects.saas_tracker_saas.name': 'Sub-Tracker App',
  'projects.saas_tracker_saas.tagline': 'A paid subscription to track your subscriptions.',
  'projects.cat_meows_translator.name': 'Meow Translator',
  'projects.cat_meows_translator.tagline': 'Spoiler: your cat still wants snacks.',
  'projects.ai_coffee_sommelier.name': 'Lunch Randomizer',
  'projects.ai_coffee_sommelier.tagline': 'Ends the daily team lunch debate in 1 click.',
  'projects.passive_aggressive_emails.name': 'Support Argue-Bot',
  'projects.passive_aggressive_emails.tagline': 'Politely wins refund tickets in 3 minutes.',
  'projects.blockchain_to_ai_renamer.name': 'Noodle Deal Radar',
  'projects.blockchain_to_ai_renamer.tagline': 'Protects every founder’s survival budget.',
  'projects.standup_bot_impersonator.name': 'Standup Auto-Talker',
  'projects.standup_bot_impersonator.tagline': 'Nods on video and says "still debugging".',
  'projects.spaghetti_to_rust_transpiler.name': 'Voice Note Shrinker',
  'projects.spaghetti_to_rust_transpiler.tagline': 'Turns 7-minute voice notes into 2 words.',
  'projects.ai_horoscope_for_stocks.name': 'Chart Horoscope',
  'projects.ai_horoscope_for_stocks.tagline': '50/50 accuracy, 100% neon charts.',
  'projects.prompt_engineering_university.name': 'Smart Question Gen',
  'projects.prompt_engineering_university.tagline': 'Makes you sound brilliant in every meeting.',
  'projects.gpu_heater_for_winter.name': 'GPU Winter Heater',
  'projects.gpu_heater_for_winter.tagline': 'Warms the room while rendering startups.',
  'projects.ai_linkedin_cringe_gen.name': 'Report Synthesizer',
  'projects.ai_linkedin_cringe_gen.tagline': 'Turns one chart into a 20-slide deck.',
  'projects.infinite_pitch_deck_maker.name': 'Pitch Deck Machine',
  'projects.infinite_pitch_deck_maker.tagline': 'Adds a hockey-stick rocket to every slide.',
  'projects.synthetic_user_buyers.name': 'Procrastination Radar',
  'projects.synthetic_user_buyers.tagline': 'Beeps whenever you open one tab too many.',
  'projects.agi_monopoly_os.name': 'Monopoly OS 9000',
  'projects.agi_monopoly_os.tagline': 'The final AI service to rule the market.',

  // Events
  'events.prod_down.title': 'PROD DOWN!',
  'events.prod_down.desc': 'Servers are smoking and slowing down code! Tap the server or hit Fix Now!',
  'events.prod_down.hint': 'Tap server ({done}/{req})',
  'events.rate_limit_429.title': 'RATE LIMIT 429',
  'events.rate_limit_429.desc': 'Cloud API hit its limit! Switch to a local model or tap to clear errors.',
  'events.rate_limit_429.hint': 'Clear errors ({done}/{req})',
  'events.investor_drone.title': 'INVESTOR INCOMING!',
  'events.investor_drone.desc': 'A funding drone is overhead! Tap it fast for bonus cash and income boost!',
  'events.investor_drone.hint': 'Tap the drone!',
};

const DICTS: Record<Lang, Record<string, string>> = {
  ru: RU,
  en: EN,
};

export function t(
  lang: Lang,
  key: string,
  params?: Record<string, string | number>,
): string {
  const dict = DICTS[lang] ?? EN;
  let value = dict[key] ?? EN[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      value = value.split(`{${k}}`).join(String(v));
    }
  }
  return value;
}

export function formatMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (!Number.isFinite(abs)) return '0';
  if (abs < 1000) {
    return `${sign}${Math.floor(abs)}`;
  }
  const units = ['K', 'M', 'B', 'T', 'Qa'];
  let unitIndex = -1;
  let scaled = abs;
  while (scaled >= 1000 && unitIndex < units.length - 1) {
    scaled /= 1000;
    unitIndex++;
  }
  const formatted = scaled >= 100 ? scaled.toFixed(0) : scaled >= 10 ? scaled.toFixed(1) : scaled.toFixed(2);
  return `${sign}${formatted.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}${units[unitIndex] ?? ''}`;
}

export function formatRate(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value < 10) return value.toFixed(1).replace(/\.0$/, '');
  return formatMoney(value);
}

export function formatDuration(seconds: number, lang: Lang): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (lang === 'ru') {
    if (h > 0) return `${h}ч ${m}м`;
    if (m > 0) return `${m}м ${rem}с`;
    return `${rem}с`;
  }
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}
