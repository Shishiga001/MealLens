import React, {
  useLayoutEffect,
  useEffect,
  useState,
  useRef,
  useMemo,
} from 'react'
import { Custom } from './product-form'
import { quickFoods, mealMatches, portionWeight, scaleRecipe } from './quick.js'
import { RepeatList, ServingOptions } from './quick.jsx'
import { validCode } from './packaging'
import {
  Star,
  Plus,
  Search,
  Camera,
  ImagePlus,
  Trash2,
  X,
  ScanBarcode,
  ArrowLeft,
  Check,
  Save,
  RefreshCw,
  Utensils,
  ChevronRight,
} from 'lucide-react'
import {
  alternatives,
  candidate,
  chooseFood,
  chooseMass,
  remember,
  mergeScan,
  reviewOrder,
  rescale,
} from './estimate'
import { Dialogue } from './dialogue'
import { statedTotal } from './photo-cues'
import { ReviewHeader, MatchInfo, PlateControl, Clarify } from './review'
import { measures } from './estimate'
import { DetailTool, Thumb } from './photo-tools'
import { undoEntry, save, uuid, api, photo, putPhoto } from './store'
import {
  Button,
  Choice,
  Field,
  Modal,
  Stats,
  Summary,
  Tabs,
  useApp,
  fmt,
} from './ui'
import {
  search,
  title,
  line,
  byId,
  foods,
  sum,
  mass,
  recipe,
  parseText,
} from './nutrition'

function encode(canvas) {
  for (const quality of [0.84, 0.74, 0.62, 0.48]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length <= 990000 && url.startsWith('data:image/jpeg;')) return url
  }
  throw Error('Image size')
}
export async function jpeg(file) {
  const img = new Image()
  const url = URL.createObjectURL(file)
  try {
    img.src = url
    await img.decode()
    const scale = Math.min(1, 1100 / Math.max(img.width, img.height)),
      canvas = document.createElement('canvas')
    canvas.width = img.width * scale
    canvas.height = img.height * scale
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    return encode(canvas)
  } finally {
    URL.revokeObjectURL(url)
  }
}
function PortionSelector({ item, apply }) {
  const { t, en, g } = useApp()
  const available = measures(item.id)
  if (!available.length) return null
  const translate = (s) =>
    en
      ? s
      : s
          .replace('ml', 'мл')
          .replace('cup', 'чашка')
          .replace('tbsp', 'ст. л.')
          .replace('tsp', 'ч. л.')
          .replace('large', 'крупный')
          .replace('medium', 'средний')
          .replace('small', 'малый')
          .replace('chopped', 'нарезанный')
          .replace('raspberries', 'ягод малины')
          .replace('slice', 'ломтик')
          .replace('fruit', 'плод')
  return (
    <Choice
      value=""
      aria-label={t('Размер порции', 'Portion size')}
      onChange={(e) => apply(Number(e.target.value))}
    >
      <option value="" disabled>
        {t('Меры и порции USDA', 'USDA serving sizes')}
      </option>
      {available.map(([count, unit, weight], i) => (
        <option key={i} value={weight}>
          {count} {translate(unit)} · {fmt(weight, 2)} {g}
        </option>
      ))}
    </Choice>
  )
}
function Webcam({ onPhoto, onError }) {
  const ref = useRef(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let closed = false,
      stream
    const stop = () => stream?.getTracks().forEach((track) => track.stop())
    const interrupt = () => {
      if (closed) return
      closed = true
      stop()
      onPhoto(null)
    }
    const hide = () => {
      if (document.hidden) interrupt()
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      onError()
      return
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', interrupt)
    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      })
      .then((s) => {
        stream = s
        if (closed) return stop()
        s.getVideoTracks()[0]?.addEventListener('ended', interrupt, {
          once: true,
        })
        ref.current.srcObject = s
        return ref.current.play()
      })
      .catch(() => {
        if (!closed) onError()
      })
    return () => {
      closed = true
      window.removeEventListener('pagehide', interrupt)
      document.removeEventListener('visibilitychange', hide)
      stop()
    }
  }, [])
  const { t } = useApp()
  return (
    <div className="stack">
      <video
        ref={ref}
        className="camera-feed"
        autoPlay
        muted
        playsInline
        onLoadedData={() => setReady(true)}
        onError={onError}
      />
      <Button
        icon={Camera}
        disabled={!ready}
        onClick={() => {
          const v = ref.current
          if (!v.videoWidth) return
          try {
            const c = document.createElement('canvas'),
              scale = Math.min(1, 1100 / Math.max(v.videoWidth, v.videoHeight))
            c.width = v.videoWidth * scale
            c.height = v.videoHeight * scale
            c.getContext('2d').drawImage(v, 0, 0, c.width, c.height)
            onPhoto(encode(c))
          } catch {
            onError()
          }
        }}
      >
        {t('Сделать снимок', 'Take photo')}
      </Button>
      <Button onClick={() => onPhoto(null)}>{t('Отмена', 'Cancel')}</Button>
    </div>
  )
}
function Upload({ camera = false, action, text, onReading, batch }) {
  return (
    <label className="upload">
      {camera ? <Camera size={19} /> : <ImagePlus size={19} />}
      {text}
      <input
        type="file"
        accept="image/*"
        multiple={!!batch}
        capture={camera ? 'environment' : undefined}
        onChange={async (e) => {
          const files = Array.from(e.target.files)
          const file = files[0]
          e.target.value = ''
          if (!file) return
          if (batch) return batch(files)
          onReading?.(true)
          try {
            await action(await jpeg(file))
          } catch {
            await action(null)
          } finally {
            onReading?.(false)
          }
        }}
      />
    </label>
  )
}
function Picker({ choose, custom, inLibrary = false, repeat, count = 0 }) {
  const { t, catalog, en, all, kcal, g, add: editRecipe } = useApp()
  const [q, setQ] = useState(''),
    [mode, set] = useState(0),
    [limit, more] = useState(18),
    [info, show] = useState()
  const { stars, lists, history, saved } = useMemo(
    () => quickFoods(all, catalog),
    [all, catalog],
  )
  const meals = mode === 5
  const list = meals ? [] : search(q, lists[mode], true)
  const matching = (row) => mealMatches(row, q)
  const templates = saved.filter(matching)
  const recent = history.filter(matching)
  const preview = [...templates, ...recent].slice(0, 2)
  return (
    <div className="stack food-picker">
      <div className="search">
        <Search size={18} />
        <input
          aria-label={t('Поиск', 'Search')}
          placeholder={t('Найти продукт или блюдо', 'Find a food or dish')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            more(18)
          }}
        />
      </div>
      <Tabs
        values={t(
          [
            'Все',
            'Избранное',
            'Недавние',
            'Мои',
            'Рецепты',
            ...(repeat ? ['Приёмы'] : []),
          ],
          [
            'All',
            'Favorites',
            'Recent',
            'Mine',
            'Recipes',
            ...(repeat ? ['Meals'] : []),
          ],
        )}
        value={mode}
        set={(i) => {
          set(i)
          more(18)
          show(null)
        }}
      />
      {repeat && mode === 0 && preview.length > 0 && (
        <RepeatList rows={preview} choose={repeat} count={count} />
      )}
      {meals && (
        <>
          {templates.length > 0 && (
            <>
              <b>{t('Сохранённые приёмы', 'Saved meals')}</b>
              <RepeatList
                rows={templates}
                choose={repeat}
                count={count}
                manage={inLibrary}
              />
            </>
          )}
          {recent.length > 0 && (
            <>
              <b>{t('Из дневника', 'From the diary')}</b>
              <RepeatList
                rows={recent.slice(0, limit)}
                choose={repeat}
                count={count}
              />
            </>
          )}
          {!templates.length && !recent.length && (
            <small>
              {t(
                'Здесь появятся записи дневника и приёмы, сохранённые закладкой.',
                'Log a meal or bookmark one in your diary to see it here.',
              )}
            </small>
          )}
          {recent.length > limit && (
            <Button onClick={() => more(limit + 20)}>
              {t('Показать ещё', 'Load more')}
            </Button>
          )}
        </>
      )}
      {q.trim() && list.length > 0 && !search(q, list).length && (
        <small>
          {t(
            'Похожие названия. Проверьте выбор.',
            'Similar names. Please check the match.',
          )}
        </small>
      )}
      {custom && !inLibrary && !meals && (
        <Button icon={Plus} onClick={() => custom({ name: q })}>
          {t('Свой продукт', 'New food')}
        </Button>
      )}
      <div className="results">
        {list.slice(0, limit).map((f) => (
          <div key={f.id}>
            <div className="row food">
              {f.items && <Thumb id={f.id} />}
              <Button
                className={'textbtn star ' + (stars.has(f.id) ? 'gold' : '')}
                title={t('Избранное', 'Favorite')}
                icon={Star}
                onClick={() =>
                  save([
                    'star:' + f.id,
                    stars.has(f.id) ? null : { kind: 'star', food: f.id },
                  ])
                }
              />
              <button
                className="foodinfo"
                onClick={() => show(info === f.id ? null : f.id)}
              >
                <b>{title(f, en)}</b>
                <small>
                  {fmt(f.n[0])} {kcal} / 100 {g} ·{' '}
                  {f.source === 'Recipe'
                    ? t('Мой рецепт', 'My recipe')
                    : f.source === 'Manual'
                      ? t('Вручную', 'Manual')
                      : f.source}
                </small>
                <small className="food-macro">
                  {t('Б / Ж / У', 'P / F / C')} ·{' '}
                  {f.n
                    .slice(1, 4)
                    .map((v) => fmt(v, 1))
                    .join(' / ')}{' '}
                  {g}
                  {f.grams || f.recentGrams
                    ? ' · ' +
                      t('Добавить ', 'Add ') +
                      fmt(portionWeight(f), 1) +
                      ' ' +
                      g
                    : ''}
                </small>
              </button>
              <Button
                className="icon addmeal"
                title={t('Добавить ', 'Add ') + title(f, en)}
                icon={Plus}
                onClick={() => choose(f)}
              />
            </div>
            {info === f.id && (
              <div className="stack details">
                <small>
                  {f.items
                    ? t('Расчёт по ингредиентам', 'Calculated from ingredients')
                    : f.full || f.ingredients}{' '}
                  {f.full
                    ? ' · FDC ' +
                      f.id +
                      ' · ' +
                      t('справочные значения', 'reference data')
                    : f.items
                      ? ''
                      : t(' · сверьте с этикеткой', ' · verify with label')}
                </small>
                {f.items && (
                  <small>
                    {f.items
                      .map((x) => title(x, en) + ' ' + x.g + g)
                      .join(', ')}
                  </small>
                )}
                <Stats n={f.n} />
                {inLibrary && f.items && (
                  <>
                    <small>
                      {t('Выход', 'Yield')} · {fmt(f.net, 1)} {g} · {f.servings}{' '}
                      × {fmt(f.grams, 1)} {g}
                    </small>
                    <Button
                      onClick={() =>
                        editRecipe({
                          recipe: true,
                          base: f,
                          items: f.items,
                          name: f.name,
                        })
                      }
                    >
                      {t('Изменить рецепт', 'Edit recipe')}
                    </Button>
                  </>
                )}
                {custom && f.kind === 'food' && !f.items && (
                  <Button onClick={() => custom(f)}>
                    {t('Изменить', 'Edit')}
                  </Button>
                )}
              </div>
            )}
          </div>
        ))}
        {!meals && !list.length && (
          <p>
            {t(
              'Пока ничего нет. Попробуйте другое название или английский запрос.',
              'No results. Try a different name.',
            )}
          </p>
        )}
        {list.length > limit && (
          <Button onClick={() => more(limit + 40)}>
            {t('Показать ещё', 'Load more')}
          </Button>
        )}
      </div>
    </div>
  )
}
export function Library() {
  const { t, add } = useApp()
  return (
    <div className="card panel stack library">
      <div className="row wraprow">
        <Button icon={Plus} onClick={() => add({ custom: {} })}>
          {t('Свой продукт', 'New food')}
        </Button>
        <Button icon={Utensils} onClick={() => add({ recipe: true })}>
          {t('Создать рецепт', 'Create recipe')}
        </Button>
        <Button icon={ScanBarcode} onClick={() => add({ mode: 3 })}>
          {t('Штрихкод и этикетка', 'Barcode & label')}
        </Button>
      </div>
      <Picker
        inLibrary
        choose={(food) => add({ food })}
        repeat={(row) => add({ items: row.items, name: row.name })}
        custom={(custom) => add({ custom })}
      />
    </div>
  )
}
export function Editor({ defaultSlot }) {
  const {
    t,
    modal,
    close,
    slots,
    day,
    en,
    kcal,
    g,
    catalog,
    profile,
    all,
    notify,
  } = useApp()
  const orig = modal.entry
  const draftKey = 'draft:' + day
  const draft = modal.draft
  const [slot, pick] = useState(
      draft?.slot ?? orig?.slot ?? modal.slot ?? defaultSlot,
    ),
    [time, when] = useState(
      draft?.time || orig?.time || new Date().toTimeString().slice(0, 5),
    )
  const [mode, tab] = useState(modal.mode || 0),
    [items, set] = useState(
      draft?.items ||
        orig?.items ||
        modal.items ||
        (modal.food ? [line(modal.food, portionWeight(modal.food))] : []),
    )
  const [name, setName] = useState(
      draft?.name || orig?.name || modal.name || '',
    ),
    [custom, edit] = useState(modal.custom),
    [replace, select] = useState(-1),
    [text, describe] = useState(draft?.text || ''),
    [code, barcode] = useState('')
  const [webcam, stream] = useState(false),
    [images, pics] = useState(
      draft?.images || (modal.image ? [modal.image] : []),
    ),
    [dialog, converse] = useState(draft?.dialog || null),
    [answers, rememberAnswers] = useState(draft?.answers || []),
    [excluded, exclude] = useState(draft?.excluded || []),
    [plate, diameter] = useState(draft?.plate || ''),
    [warning, warn] = useState(''),
    [busy, wait] = useState(false),
    [cooking, make] = useState(!!modal.recipe),
    [yieldG, weight] = useState(modal.base?.net ?? ''),
    [servings, portion] = useState(modal.base?.servings ?? 1),
    [review, showReview] = useState(draft?.review ? draft.images : null)
  const [batchSize, batchTarget] = useState('')
  const [cover, setCover] = useState()
  const [proposal, propose] = useState(null)
  const [previous, old] = useState(),
    [deleting, confirm] = useState(false)
  const hadImages = useRef(false)
  const canDraft = profile.photos && !orig && !cooking && modal.menuId == null
  const [draftAt, markDraft] = useState(null)
  useEffect(() => {
    if (!canDraft) return
    if (!images.length) {
      if (draft || hadImages.current) void putPhoto(draftKey, null)
      hadImages.current = false
      return
    }
    hadImages.current = true
    markDraft(null)
    let active = true
    const at = Date.now()
    putPhoto(
      draftKey,
      images.length
        ? {
            images,
            items,
            answers,
            excluded,
            dialog,
            text,
            plate,
            slot,
            time,
            name,
            review: !!review,
            at,
          }
        : null,
    )
      .then(() => {
        if (active) markDraft(at)
      })
      .catch(() => {
        if (!active) return
        markDraft(false)
        warn(
          t(
            'Черновик не сохранён. Проверьте место на устройстве.',
            'Could not save draft. Check available storage.',
          ),
        )
      })
    return () => {
      active = false
    }
  }, [
    images,
    items,
    answers,
    excluded,
    dialog,
    text,
    plate,
    slot,
    time,
    name,
    review,
    canDraft,
  ])
  const feedback = useRef(null)
  useLayoutEffect(() => {
    if (!busy && !warning) return
    feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [busy, warning])
  const lock = useRef(false)
  const [reading, read] = useState(false)
  const before = useRef(items.length)
  const scanInput = useRef(null)
  const scrollToReview = useRef(false)
  const refine = () => {
    tab(1)
    select(-1)
    requestAnimationFrame(() =>
      scanInput.current?.scrollIntoView({ block: 'start' }),
    )
  }
  useLayoutEffect(() => {
    if (scrollToReview.current) {
      const dialog = scanInput.current?.closest('dialog')
      dialog?.scrollTo(0, 0)
      scrollToReview.current = false
      before.current = items.length
      // WebKit can restore the old scroll position while the photo is decoded.
      const frame = requestAnimationFrame(() => dialog?.scrollTo(0, 0))
      return () => cancelAnimationFrame(frame)
    } else if (items.length > before.current && !items.at(-1)?.extra) {
      const rows = document.querySelectorAll('dialog .ingredient')
      rows[before.current]?.scrollIntoView({ block: 'nearest' })
    }
    before.current = items.length
  }, [items, review])
  useEffect(() => {
    document.querySelector('dialog')?.scrollTo(0, 0)
  }, [custom])
  useEffect(() => {
    if (profile.photos && (orig || modal.base))
      photo((orig || modal.base).id).then(old)
  }, [])
  const valid =
    items.length > 0 &&
    items.every((x) => x.n && +x.g > 0 && x.g <= 20000) &&
    items.length <= 60
  const approx = items.some((x) => x.estimate)
  const net = yieldG === '' ? mass(items) : +yieldG
  const computed =
    valid &&
    net > 0 &&
    net <= 20000 &&
    Number.isInteger(servings) &&
    servings >= 1 &&
    servings <= 1000
      ? recipe(items, net, servings)
      : null
  const resized =
    cooking && computed && batchSize !== servings
      ? scaleRecipe(items, net, servings, batchSize)
      : null
  const knownProduct = (value) =>
    catalog.find((f) => f.kind === 'food' && f.code === value)
  const setAt = (i, x) => set(items.map((a, j) => (j === i ? x : a)))
  const choose = (f) => {
    if (replace >= 0) {
      const x = items[replace]
      setAt(replace, chooseFood(x, f))
      select(-1)
    } else set([...items, line(f, portionWeight(f))])
    edit(null)
  }
  const request = async (fn) => {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try {
      await fn()
    } catch (e) {
      warn(
        e.status === 429
          ? t('Сервис занят. Повторите позже.', 'Busy, try again later.')
          : e.status === 401
            ? t('Войдите в аккаунт.', 'Sign in first.')
            : e.status === 404
              ? t(
                  'Продукт не найден. Добавьте вручную.',
                  'Product not found. Enter manually.',
                )
              : t(
                  'Не удалось обработать запрос. Проверьте подключение и запуск локальной модели или введите данные вручную.',
                  'Request failed. Check connectivity and local model or enter manually.',
                ),
      )
    } finally {
      wait(false)
      lock.current = false
    }
  }
  function match(data, facts = [], size = plate, preview = false) {
    if (!data.items.length) {
      warn(
        mode !== 1
          ? t(
              'Не удалось определить продукты. Уточните описание.',
              'Could not identify foods. Please revise the description.',
            )
          : t(
              'Не вижу еды. Снимите всю тарелку сверху при хорошем освещении.',
              'No food found. Try a well-lit photo of the whole plate from above.',
            ),
      )
      return
    }
    const isPhoto = mode === 1
    const results = data.items.map((x) => ({
      ...candidate(x, catalog, {
        plate: isPhoto ? size : undefined,
        views: images.length,
      }),
      fromPhoto: isPhoto,
      ...(x.fixedFood ? { corrected: true, foodEdited: true } : {}),
      ...(x.fixedMass
        ? {
            corrected: true,
            massEdited: true,
            low: undefined,
            high: undefined,
            basis: 'manual',
          }
        : {}),
    }))
    select(-1)
    let merged = mergeScan(items, results, isPhoto, excluded)
    if (isPhoto) merged = reviewOrder(merged)
    if (!merged.length) {
      warn(
        t(
          'Все найденные продукты уже исключены. Верните нужный продукт или добавьте его вручную.',
          'All detected foods were removed. Restore an item or add it manually.',
        ),
      )
      converse(null)
      return
    }
    const net =
      isPhoto &&
      (Number(facts.find((a) => a.kind === 'total')?.value) ||
        statedTotal(text) ||
        facts.map((a) => statedTotal(a.value)).find(Boolean))
    if (net) {
      const adjusted = rescale(merged, net)
      if (adjusted) merged = adjusted
      else if (Math.abs(mass(merged) - net) > 0.05) {
        warn(
          t(
            'Проверьте общий вес. Он не согласуется с указанными порциями.',
            'Check total weight against fixed portions.',
          ),
        )
        return
      }
    }
    if (preview && items.length) {
      propose({ merged, facts, size })
      document.querySelector('dialog')?.scrollTo(0, 0)
      return
    }
    acceptScan(merged, facts, size)
  }
  function acceptScan(merged, facts, size) {
    if (mode === 1) {
      rememberAnswers(facts)
      converse(null)
      if (size) diameter(size)
      showReview([...images])
    }
    scrollToReview.current = true
    set(merged)
  }
  async function viaBarcode(number) {
    if (!validCode(number))
      return warn(t('Проверьте цифры штрихкода.', 'Check barcode digits.'))
    const saved = knownProduct(number)
    if (saved) {
      choose(saved)
      return
    }
    try {
      const data = await api('barcode', { code: number })
      edit({ ...data, n: data.volume ? [] : data.n })
    } catch (e) {
      if ([401, 404, 429].includes(e.status)) throw e
      warn(
        t(
          'Open Food Facts недоступен. Код сохранён в форме. Повторите поиск, сфотографируйте этикетку или введите данные вручную.',
          'Open Food Facts is unavailable. The code is still in the form. Retry, scan the label or enter the values manually.',
        ),
      )
    }
  }
  const analyze = (stage = 'preview', facts = answers) =>
    request(async () => {
      if (mode !== 1)
        return match(await api('ai', { mode: 'meal', images: [], note: text }))
      const size =
        +(facts.find((a) => a.kind === 'plate')?.value || plate) || undefined
      const data = await api('ai', {
        mode: 'meal',
        stage,
        images,
        note: text,
        plate: size,
        answers: facts,
      })
      if (stage === 'preview' && data.questions?.length) {
        const pending = data.questions.filter(
          (q) =>
            !facts.some((a) => a.kind === q.kind) &&
            !(q.kind === 'view' && images.length >= 5) &&
            !(
              ['total', 'rice'].includes(q.kind) &&
              items.length &&
              items.every((x) => x.massEdited || !x.estimate)
            ) &&
            !(
              q.kind === 'preparation' &&
              items.some((x) => x.foodEdited && x.group === 'chicken')
            ) &&
            !(
              q.kind === 'ingredients' &&
              excluded.some((x) => x.key === q.subject?.toLowerCase())
            ) &&
            !(
              q.kind === 'poultry' &&
              items.some(
                (x) =>
                  x.foodEdited && ['171477', '171496', '172388'].includes(x.id),
              )
            ),
        )
        if (pending.length && facts.length < 8) {
          converse({
            questions: pending.slice(0, 8 - facts.length),
            original: images,
          })
          return
        }
      }
      match(data, facts, size, stage === 'components')
    })
  const badPhoto = () =>
    warn(
      t(
        'Файл не читается. Попробуйте JPEG.',
        'Cannot read the file. Try JPEG.',
      ),
    )
  async function addFiles(files) {
    read(true)
    warn('')
    const collected = []
    const space = 5 - images.length
    try {
      for (const file of files.slice(0, space)) {
        try {
          collected.push(await jpeg(file))
        } catch {
          badPhoto()
        }
      }
      if (files.length > space)
        warn(
          t(
            'Для одного блюда можно выбрать до 5 фото. Остальные пропущены.',
            'Up to 5 photos per meal. Extra files were skipped.',
          ),
        )
      pics((old) => [...old, ...collected].slice(0, 5))
    } finally {
      read(false)
    }
  }
  const photos = (
    <div className="photo-input">
      <div className="view-strip">
        {images.map((url, i) => (
          <button
            className="preview"
            key={i}
            disabled={busy || reading}
            aria-label={t('Удалить фото ', 'Remove photo ') + (i + 1)}
            onClick={() => {
              pics(images.filter((_, j) => i !== j))
              warn('')
              if (images.length === 1) {
                rememberAnswers([])
                exclude([])
                converse(null)
                stream(false)
              }
            }}
          >
            <img src={url} alt="" />
            <X size={15} />
          </button>
        ))}
      </div>
      {webcam ? (
        <Webcam
          onPhoto={(url) => {
            stream(false)
            if (url) pics((old) => [...old, url].slice(0, 5))
          }}
          onError={() => {
            stream(false)
            warn(
              t(
                'Камера недоступна. Проверьте разрешение или загрузите фото.',
                'Camera unavailable. Check permissions or upload a file.',
              ),
            )
          }}
        />
      ) : (
        !busy &&
        !reading &&
        images.length < 5 && (
          <div className="row">
            <Button icon={Camera} onClick={() => stream(true)}>
              {t('Камера', 'Camera')}
            </Button>
            <Upload
              batch={addFiles}
              text={t('Загрузить фото', 'Upload photos')}
            />
          </div>
        )
      )}

      {reading && (
        <small role="status">
          {t('Подготовка фото…', 'Preparing images…')}
        </small>
      )}
      {!!images.length && !orig && !cooking && modal.menuId == null && (
        <small className="draft-status" role="status">
          {!profile.photos
            ? t(
                'Черновик выключен. Для восстановления включите хранение фото в настройках.',
                'Drafts are off. Enable local photos in Settings for recovery.',
              )
            : draftAt === false
              ? t('Черновик не сохранён', 'Draft not saved')
              : draftAt
                ? t('Черновик на устройстве · 24 ч', 'Local draft · 24 hours')
                : t('Сохранение черновика…', 'Saving draft…')}
        </small>
      )}
    </div>
  )
  const blocked =
    busy ||
    reading ||
    webcam ||
    !images.length ||
    (plate !== '' && (plate < 5 || plate > 80))
  const scan = async (url) => {
    if (!url) return badPhoto()
    return request(async () => {
      let value
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        value = (
          await new BrowserMultiFormatReader().decodeFromImageUrl(url)
        ).getText()
      } catch {}
      if (!value) {
        warn(
          t(
            'Штрихкод не читается. Снимите крупнее или введите цифры.',
            'Cannot read barcode. Move closer or type the number.',
          ),
        )
        return
      }
      barcode(value)
      await viaBarcode(value)
    })
  }
  const submit = () =>
    request(async () => {
      if (cooking) {
        const id = modal.base?.id || uuid()
        const f = {
          kind: 'food',
          id,
          name: name.trim(),
          items,
          n: computed.n,
          grams: computed.grams,
          net,
          servings,
          source: 'Recipe',
        }
        await save([id, f])
        if (profile.photos && (cover || images[0] || previous))
          await putPhoto(id, cover || images[0] || previous).catch(() => {})
      } else {
        const id = orig?.id || uuid(),
          data = {
            kind: 'entry',
            slot,
            time,
            name,
            items,
            day,
            created: orig?.created || Date.now(),
            updated: Date.now(),
          }
        const updates = [[id, data]]
        const menu = all.find((x) => x.id === 'plan:' + day)
        if (!orig && modal.menuId != null && menu?.ids.includes(modal.menuId)) {
          const index = menu.ids.indexOf(modal.menuId)
          updates.push([
            menu.id,
            {
              ...menu,
              ids: menu.ids.filter((_, i) => i !== index),
              factors: menu.factors?.filter((_, i) => i !== index),
              pins: menu.pins?.filter((id) => id !== modal.menuId),
              checked: [],
            },
          ])
        }
        if (orig)
          updates.push([
            uuid(),
            { kind: 'history', day, at: Date.now(), entry: orig },
          ])
        if (profile.remember !== false) {
          for (const x of items) {
            if (
              !x.key ||
              !x.corrected ||
              (!x.massEdited && !x.foodEdited) ||
              orig?.items.includes(x)
            )
              continue
            const memory = remember(x, all, id)
            updates.push([memory.id || uuid(), memory.data])
          }
        }
        await save(...updates)
        if (profile.photos && (review || images)[0])
          await putPhoto(id, (review || images)[0]).catch(() => {})
      }
      if (profile.photos && (draft || images.length) && !orig)
        await putPhoto(draftKey, null).catch(() => {})
      close()
      notify(
        cooking
          ? t('Рецепт сохранён', 'Recipe saved')
          : t('Запись сохранена', 'Entry saved'),
      )
    })
  const remove = async () => {
    const history = uuid()
    await save(
      [orig.id, null],
      [
        history,
        { kind: 'history', day, at: Date.now(), entry: orig, deleted: true },
      ],
    )
    await putPhoto(orig.id, null)
    close()
    notify({
      text: t('Запись удалена', 'Deleted'),
      undo: async () => {
        try {
          await undoEntry(orig, history)
          if (previous && profile.photos) await putPhoto(orig.id, previous)
          notify(t('Запись восстановлена', 'Restored'))
        } catch {
          notify(t('Проверьте историю изменений', 'Check history'))
        }
      },
    })
  }
  return (
    <Modal
      title={
        dialog
          ? t('Уточним блюдо', 'Meal details')
          : custom
            ? t('Свой продукт', 'Custom food')
            : cooking
              ? t('Новый рецепт', 'New recipe')
              : review && approx
                ? t('Проверка блюда', 'Review meal')
                : orig
                  ? t('Приём пищи', 'Edit meal')
                  : t('Добавить еду', 'Add food')
      }
      onClose={close}
    >
      {proposal ? (
        <section className="stack">
          <h3>
            {t('Повторный разбор по ингредиентам', 'Ingredient breakdown')}
          </h3>
          <small>
            {t(
              'Проверьте новый вариант. Ваши правки и исключения сохранятся.',
              'Review the new breakdown. Your edits and exclusions will be kept.',
            )}
          </small>
          {proposal.merged.map((x, i) => (
            <div className="between" key={i}>
              <span>
                {title(x, en)}
                {!x.n && <small> · {t('Нужна проверка', 'Check match')}</small>}
              </span>
              <b>
                {fmt(x.g, 1)} {g}
              </b>
            </div>
          ))}
          <Button
            className="primary"
            onClick={() => {
              acceptScan(proposal.merged, proposal.facts, proposal.size)
              propose(null)
            }}
          >
            {t('Применить состав', 'Apply ingredients')}
          </Button>
          <Button onClick={() => propose(null)}>
            {t('Оставить прежний состав', 'Keep original')}
          </Button>
        </section>
      ) : dialog ? (
        <Dialogue
          session={dialog}
          persist={(rows) => converse((d) => (d ? { ...d, history: rows } : d))}
          photos={photos}
          images={images}
          busy={busy}
          warning={warning}
          reading={reading || webcam}
          back={() => {
            converse(null)
            stream(false)
            warn('')
          }}
          finish={(rows) => analyze('refine', [...answers, ...rows])}
        />
      ) : custom ? (
        <Custom
          initial={custom}
          back={() => (modal.custom ? close() : edit(null))}
          done={
            modal.custom
              ? () => {
                  close()
                  notify(t('Продукт сохранён', 'Food saved'))
                }
              : choose
          }
        />
      ) : (
        <>
          <div style={{ display: 'contents' }} inert={busy}>
            {review && approx && (
              <ReviewHeader
                images={review}
                items={items}
                valid={valid}
                onRefine={refine}
                onComponents={
                  mode === 1 && !blocked ? () => analyze('components') : null
                }
              />
            )}
            {!cooking && (
              <div className="fields meal-time">
                <Field
                  label={t('Приём пищи', 'Meal')}
                  options={slots}
                  value={slot}
                  onChange={(v) => pick(+v)}
                />
                <Field type="time" label={day} value={time} onChange={when} />
              </div>
            )}
            {(items.length > 0 || cooking) && (
              <Field
                label={
                  cooking
                    ? t('Название рецепта', 'Recipe name')
                    : t('Название блюда', 'Dish name')
                }
                value={name}
                maxLength={120}
                placeholder={t('Например, боул с лососем', 'Salmon bowl')}
                onChange={setName}
              />
            )}
            {previous && !review && !cover && (
              <img className="preview" src={previous} alt="" />
            )}
            {cooking && profile.photos && (
              <>
                {cover && <img className="preview" alt="" src={cover} />}
                <Upload
                  text={t('Фото рецепта', 'Recipe photo')}
                  action={(url) => (url ? setCover(url) : badPhoto())}
                />
              </>
            )}
            {cooking && !profile.photos && (
              <small>
                {t(
                  'Для обложки разрешите хранение фото в настройках.',
                  'Enable local photo storage in Settings for recipe covers.',
                )}
              </small>
            )}
            {approx && (
              <div className="ingredients-heading">
                <h3>
                  {t('Состав', 'Ingredients')} · {items.length}
                </h3>
                <small>
                  {t(
                    'Нажмите на название, чтобы заменить продукт.',
                    'Tap a name to change the food.',
                  )}
                </small>
              </div>
            )}
            {items.map((x, i) => {
              const options =
                x.group && foods.filter((f) => f.group === x.group)
              return (
                <div
                  className="ingredient"
                  key={i + ':' + (x.key || '')}
                  data-check={
                    !x.n
                      ? 'missing'
                      : x.estimate && x.clarity === 'low' && !x.foodEdited
                        ? 'uncertain'
                        : undefined
                  }
                >
                  <div className="row ingredient-line">
                    <button
                      className="foodinfo"
                      onClick={() => {
                        select(replace === i ? -1 : i)
                      }}
                    >
                      <b>
                        {title(x, en)} <RefreshCw size={13} />
                      </b>
                      <small>
                        {x.n
                          ? fmt((x.g * x.n[0]) / 100) +
                            ' ' +
                            kcal +
                            ' · ' +
                            x.source
                          : t('Выберите соответствие', 'Choose match')}
                        {x.learned
                          ? t(' · ваша порция', ' · usual portion')
                          : ''}
                      </small>
                    </button>
                    <input
                      aria-label={t('Масса', 'Grams')}
                      inputMode="decimal"
                      type="number"
                      min="0.1"
                      max="20000"
                      step="any"
                      value={x.g}
                      onChange={(e) =>
                        setAt(
                          i,
                          chooseMass(
                            x,
                            e.target.value === '' ? '' : +e.target.value,
                          ),
                        )
                      }
                    />
                    {g}
                    <Button
                      className="textbtn"
                      icon={X}
                      title={t('Удалить', 'Remove')}
                      onClick={() => {
                        if (x.fromPhoto) exclude([...excluded, x])
                        set(items.filter((_, j) => j !== i))
                        select(-1)
                      }}
                    />
                  </div>
                  <ServingOptions
                    item={x}
                    apply={(v) => setAt(i, chooseMass(x, v))}
                  />
                  {x.estimate && (
                    <MatchInfo item={x} update={(v) => setAt(i, v)} />
                  )}
                  {x.fromPhoto && (
                    <DetailTool
                      key={x.id + ':' + x.key}
                      x={x}
                      images={review || images}
                      items={items}
                      update={(v) => setAt(i, v)}
                    />
                  )}
                  {x.n && (
                    <small>
                      {t('Б / Ж / У', 'P / F / C')} ·{' '}
                      {x.n
                        .slice(1, 4)
                        .map((v) => fmt((v * x.g) / 100, 1))
                        .join(' / ')}{' '}
                      {g}
                    </small>
                  )}
                  {x.estimate && x.clarity === 'low' && !x.foodEdited && (
                    <small className="verify-food">
                      {!x.n
                        ? t(
                            'Какой это продукт? Выберите его из базы.',
                            'Which food is this? Select a match.',
                          )
                        : options
                          ? t(
                              'Как приготовлен продукт? Проверьте вариант ниже.',
                              'How was this prepared? Check the option below.',
                            )
                          : t(
                              'Верно определён продукт?',
                              'Is the food correct?',
                            )}
                    </small>
                  )}
                  {x.estimate &&
                    (!x.n || (x.clarity === 'low' && !x.foodEdited)) &&
                    replace !== i && (
                      <div className="match-choices">
                        {x.n && (
                          <Button
                            icon={Check}
                            onClick={() =>
                              setAt(i, {
                                ...x,
                                corrected: true,
                                foodEdited: true,
                              })
                            }
                          >
                            {t('Всё верно', 'Confirm match')}
                          </Button>
                        )}
                        {alternatives(x.key)
                          .filter((id) => id !== x.id && byId[id])
                          .map((id) => (
                            <Button
                              key={id}
                              onClick={() => setAt(i, chooseFood(x, byId[id]))}
                            >
                              {title(byId[id], en)}
                              {x.g > 0 && (
                                <small>
                                  {fmt((x.g * byId[id].n[0]) / 100)} {kcal}
                                </small>
                              )}
                            </Button>
                          ))}
                        <Button icon={Search} onClick={() => select(i)}>
                          {t('Найти в базе', 'Search database')}
                        </Button>
                      </div>
                    )}
                  {options && (
                    <Choice
                      aria-label={t('Приготовление', 'Preparation')}
                      value={x.id}
                      onChange={(e) =>
                        setAt(i, chooseFood(x, byId[e.target.value]))
                      }
                    >
                      {options.map((f) => (
                        <option key={f.id} value={f.id}>
                          {title(f, en)}
                        </option>
                      ))}
                    </Choice>
                  )}
                  {x.estimate ? (
                    <details className="portion-options">
                      <summary>
                        {t('Уточнить порцию', 'Refine portion')}
                        {x.geometry
                          ? ' · ' + x.geometry.diameter + t(' см', ' cm')
                          : ''}
                      </summary>
                      <small>
                        {t('Модель', 'Model')} · {x.key}
                      </small>
                      <PortionSelector
                        item={x}
                        apply={(v) => setAt(i, chooseMass(x, v, 'measure'))}
                      />
                      {x.geometry && (
                        <PlateControl
                          key={
                            x.id +
                            ':' +
                            x.key +
                            ':' +
                            JSON.stringify(x.geometry)
                          }
                          item={x}
                          update={(v) => setAt(i, v)}
                        />
                      )}
                      <small>
                        {t(
                          'Для точного веса введите граммы с весов в поле сверху.',
                          'Enter the weight from a scale above for a measured portion.',
                        )}
                      </small>
                    </details>
                  ) : (
                    <PortionSelector
                      item={x}
                      apply={(v) => setAt(i, chooseMass(x, v, 'measure'))}
                    />
                  )}
                  {replace === i && <Picker choose={choose} custom={edit} />}
                </div>
              )
            })}
            {excluded.length > 0 && (
              <div className="match-choices">
                {excluded.map((x, i) => (
                  <Button
                    key={i}
                    onClick={() => {
                      exclude(excluded.filter((_, j) => i !== j))
                      set([...items, x])
                    }}
                  >
                    {t('Вернуть', 'Restore')} · {title(x, en)}
                  </Button>
                ))}
              </div>
            )}
            {approx && (
              <Clarify
                answered={answers.map((a) => a.kind)}
                note={text}
                items={items}
                setItems={(next) => {
                  select(-1)
                  set(next)
                }}
                valid={valid}
              />
            )}
            {cooking && (
              <div className="fields">
                <Field
                  type="number"
                  label={t('Готовый вес, г', 'Final weight, g')}
                  placeholder={String(mass(items))}
                  value={yieldG}
                  onChange={weight}
                />
                <Field
                  type="number"
                  label={t('Порций', 'Servings')}
                  value={servings}
                  onChange={portion}
                />
              </div>
            )}
            {cooking && valid && !computed && (
              <small role="alert">
                {t(
                  'Укажите выход до 20 000 г и целое число порций от 1 до 1000.',
                  'Use a yield up to 20,000 g and 1 to 1,000 whole servings.',
                )}
              </small>
            )}
            {cooking && valid && (
              <details className="workout recipe-resize">
                <summary>
                  {t('Изменить количество ингредиентов', 'Scale ingredients')}
                </summary>
                <small>
                  {t(
                    'Умножим ингредиенты и готовый вес в одной пропорции. После приготовления уточните выход.',
                    'Scales ingredients and yield together. Check the cooked weight afterwards.',
                  )}
                </small>
                <Field
                  type="number"
                  min={1}
                  max={1000}
                  label={t('Новый объём, порции', 'New batch size')}
                  value={batchSize}
                  onChange={batchTarget}
                />
                {resized && (
                  <div className="list">
                    {resized.items.map((x, i) => (
                      <div className="between" key={i}>
                        <span>{title(x, en)}</span>
                        <b>
                          {fmt(x.g, 2)} {g}
                        </b>
                      </div>
                    ))}
                  </div>
                )}
                <Button
                  disabled={!resized}
                  onClick={() => {
                    set(resized.items)
                    weight(resized.net)
                    portion(resized.servings)
                    batchTarget('')
                  }}
                >
                  {t('Пересчитать ингредиенты', 'Apply new batch size')}
                </Button>
              </details>
            )}
            {cooking && valid && (
              <div className="between">
                <small>
                  {t('До приготовления', 'Before cooking')} ·{' '}
                  {fmt(mass(items), 1)} {g} → {fmt(net, 1)} {g}
                </small>
                <Button onClick={() => portion(Math.max(1, +servings - 1))}>
                  −
                </Button>
                <b>{servings}</b>
                <Button
                  disabled={servings >= 1000}
                  onClick={() => portion(+servings + 1)}
                >
                  +
                </Button>
              </div>
            )}
            {valid && (
              <small>
                {t('Суммарная масса', 'Total weight')} · {fmt(mass(items), 1)}{' '}
                {g}
              </small>
            )}
            {valid &&
              (cooking && computed ? (
                <>
                  <b>{t('На 100 г', 'Per 100 g')}</b>
                  <Summary n={computed.n} />
                  <b>
                    {t('Порция', 'Serving')} · {fmt(computed.grams, 1)} {g}
                  </b>
                  <Summary n={computed.portion} />
                </>
              ) : (
                <Summary n={sum(items)} />
              ))}
            {items.length > 0 && (
              <div className="row sticky-save">
                <Button
                  className="primary grow"
                  disabled={
                    !valid ||
                    busy ||
                    !time ||
                    (cooking && (!name.trim() || !computed || yieldG === 0))
                  }
                  onClick={submit}
                  icon={Check}
                >
                  {cooking
                    ? t('Сохранить рецепт', 'Save recipe')
                    : t('Сохранить в дневник', 'Save to diary')}
                </Button>
                {!cooking && (
                  <Button
                    icon={Save}
                    title={t('Сохранить как рецепт', 'Save as recipe')}
                    onClick={() => make(true)}
                  />
                )}
              </div>
            )}
            {orig && (
              <Button
                className="danger"
                icon={Trash2}
                onClick={() => (deleting ? remove() : confirm(true))}
              >
                {deleting
                  ? t('Подтвердить удаление', 'Confirm delete')
                  : t('Удалить запись', 'Delete entry')}
              </Button>
            )}
            {cooking && !modal.base && (
              <Button onClick={() => make(false)}>
                {t('Вернуться к записи', 'Back to entry')}
              </Button>
            )}
          </div>
          <div className="scan-input" id="scan-input" ref={scanInput}>
            {review && <h3>{t('Дополнить или уточнить', 'Add or refine')}</h3>}
            <Tabs
              values={t(
                ['Поиск', 'Фото', 'Текст', 'Штрихкод'],
                ['Search', 'Photo', 'Text', 'Barcode'],
              )}
              value={mode}
              set={(i) => {
                if (busy || reading) return
                tab(i)
                stream(false)
                select(-1)
                warn('')
              }}
            />
          </div>
          {busy && (
            <div ref={feedback} className="loading scan-busy" role="status">
              {mode === 1
                ? t('Сопоставляю снимки · ', 'Comparing views · ') +
                  images.length
                : t('Обработка…', 'Processing…')}
            </div>
          )}
          {warning && (
            <p ref={feedback} role="alert" className="warning">
              {warning}
            </p>
          )}
          {mode === 0 && replace < 0 && (
            <Picker
              choose={choose}
              custom={edit}
              count={items.length}
              repeat={(row) => {
                if (!items.length && !name) setName(row.name || '')
                set([...items, ...row.items])
              }}
            />
          )}
          {mode === 1 && (
            <>
              <div className="between">
                <b>{t('Одно блюдо', 'One meal')}</b>
                <small>
                  {images.length} / 5 {t('фото', 'photos')}
                </small>
              </div>
              <small>
                {t(
                  'Снимите тарелку сверху. Можно выбрать сразу несколько ракурсов, включая вид сбоку.',
                  'Start from above. Add a side view or select several photos together.',
                )}
              </small>
              {review && (
                <small>
                  {t(
                    'Повторный анализ обновит оценки. Ваши исправления и добавленные продукты сохранятся.',
                    'A new scan refreshes estimates and keeps corrections and manual entries.',
                  )}
                </small>
              )}
              {photos}
              <Field
                label={t(
                  'Диаметр тарелки, см (по желанию)',
                  'Plate diameter, cm (optional)',
                )}
                value={plate}
                type="number"
                min={5}
                max={80}
                disabled={busy}
                onChange={(v) => {
                  diameter(v)
                  rememberAnswers(answers.filter((x) => x.kind !== 'plate'))
                }}
              />
              <Field
                label={t('Уточнения', 'Notes')}
                value={text}
                disabled={busy}
                onChange={describe}
                maxLength={500}
                placeholder={t(
                  'Например, рис, курица на гриле',
                  'E.g. rice, grilled chicken',
                )}
              />
              <Button
                className="primary"
                icon={Camera}
                disabled={blocked}
                onClick={() => analyze()}
              >
                {t('Распознать блюдо', 'Analyze meal')}
              </Button>
              <Button
                className="textbtn"
                disabled={blocked}
                onClick={() => analyze('quick')}
              >
                {t('Быстрый анализ', 'Quick analysis')}
              </Button>
              <small>
                {t(
                  'При необходимости ИИ задаст уточняющие вопросы. В быстром режиме вопросов нет. Снимки обрабатывает модель на сервере приложения.',
                  'Quick mode skips follow-up questions. Images are processed on the app server.',
                )}{' '}
                {profile.photos
                  ? t(
                      'Снимки черновика остаются на устройстве до 24 ч. После сохранения останется первый.',
                      'Draft images stay locally for up to 24 h. Saving keeps the first.',
                    )
                  : t('Снимки не сохраняются.', 'Photos are not retained.')}
              </small>
            </>
          )}
          {mode === 2 && (
            <>
              <Field
                label={t(
                  'Состав и вес через запятую',
                  'Foods and weights separated by commas',
                )}
                placeholder={t(
                  'Рис 150 г, курица 120 г',
                  'Rice 150 g, chicken 120 g',
                )}
                value={text}
                onChange={describe}
                maxLength={500}
              />
              <Button
                disabled={!text.trim()}
                onClick={() => {
                  set([...items, ...parseText(text, catalog)])
                  describe('')
                }}
              >
                {t('Разобрать по справочнику', 'Match offline')}
              </Button>
              <small>
                {t(
                  'Без веса подставляется 100 г. Проверьте совпадения.',
                  'Defaults to 100 g. Check matches.',
                )}
              </small>
              <Button disabled={!text.trim() || busy} onClick={() => analyze()}>
                {t('Разобрать с ИИ', 'Analyze with AI')}
              </Button>
            </>
          )}
          {mode === 3 && (
            <>
              <Upload
                camera
                text={t('Сканировать штрихкод', 'Scan barcode')}
                action={scan}
              />
              <Upload
                text={t('Фото штрихкода', 'Upload barcode')}
                action={scan}
              />
              <Field
                label="EAN / UPC"
                value={code}
                onChange={(v) => {
                  barcode(v.replace(/[\s-]/g, ''))
                  warn('')
                }}
                inputMode="numeric"
              />
              <Button
                disabled={busy || !validCode(code)}
                onClick={() => request(() => viaBarcode(code))}
              >
                {validCode(code) && knownProduct(code)
                  ? t('Добавить из моих продуктов', 'Add from my foods') +
                    ' · ' +
                    knownProduct(code).name
                  : t('Найти', 'Search') + ' · Open Food Facts'}
              </Button>
              {code && !validCode(code) && (
                <small role="alert">
                  {t(
                    'Проверьте длину и контрольную цифру EAN / UPC.',
                    'Check the EAN / UPC length and check digit.',
                  )}
                </small>
              )}
              <small>
                Open Food Facts · ODbL ·{' '}
                {t(
                  'Данные сообщества, сверьте с упаковкой',
                  'Community data, verify against label',
                )}
              </small>
              <Upload
                text={t(
                  'Распознать этикетку и состав',
                  'Read nutrition label and ingredients',
                )}
                action={(url) =>
                  url
                    ? request(async () => {
                        const r = await api('ai', {
                          mode: 'label',
                          images: [url],
                        })
                        edit({
                          name: r.name,
                          ingredients: r.ingredients,
                          n: r.per100g ? r.nutrients : [],
                          grams: r.grams,
                          serving: r.serving,
                          code: validCode(code) ? code : undefined,
                          source: 'AI · label',
                        })
                      })
                    : badPhoto()
                }
              />
              <Button
                onClick={() =>
                  edit(validCode(code) ? knownProduct(code) || { code } : {})
                }
              >
                {t('Ввести вручную', 'Enter manually')}
              </Button>
            </>
          )}
        </>
      )}
    </Modal>
  )
}
