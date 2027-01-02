/**
 * Release notes shown in 设置 → 关于.
 *
 * Each item carries its own translations instead of going through the global
 * dictionary: the log is content (it grows every release) and keeping it in one
 * file makes adding an entry a single-place edit. Resolution order is
 * language → Traditional Chinese → English, so an untranslated line still reads
 * sensibly instead of showing a raw key.
 */

import type { Lang } from "./i18n";

export type ReleaseKind = "new" | "improve" | "fix";

export interface ReleaseItem {
  kind: ReleaseKind;
  text: Partial<Record<Lang, string>> & { zh: string; en: string };
}

export interface Release {
  version: string;
  date: string;
  /** Headline of the release, one line. */
  title: Partial<Record<Lang, string>> & { zh: string; en: string };
  items: ReleaseItem[];
}

export const RELEASES: Release[] = [
  {
    version: "1.55.2",
    date: "2027-01-02",
    title: {
      zh: "网络文件夹中的快速切换更可靠",
      en: "Quick Switch works reliably in network folders",
      ja: "ネットワークフォルダーでのクイック切り替えを改善",
      es: "El cambio rápido funciona de forma fiable en carpetas de red",
      "zh-TW": "網路資料夾中的快速切換更可靠",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "从资源管理器里的网络文件夹切回对话框时恢复自动跳转，网络目录也会进入最近目录",
          en: "Returning from a network folder in Explorer to a dialog auto-jumps again, and network folders appear in recents",
          ja: "エクスプローラーのネットワークフォルダーからダイアログに戻ると再び自動ジャンプし、ネットワークフォルダーも最近使った場所に並ぶ",
          es: "Al volver de una carpeta de red en el Explorador a un diálogo se reanuda el salto automático y las carpetas de red aparecen en recientes",
          "zh-TW": "從檔案總管的網路資料夾切回對話方塊時恢復自動跳轉，網路目錄也會進入最近目錄",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "网络路径的正反斜杠与大小写写法在最近目录、路径识别和跳转中按同一处处理",
          en: "Network paths with either slash style or casing are treated as one place in recents, path detection and jumps",
          ja: "スラッシュの向きや大文字小文字が異なるネットワークパスを、最近使った場所・パス判定・ジャンプで同じ場所として扱う",
          es: "Las rutas de red con distinto tipo de barra o mayúsculas se tratan como un solo lugar en recientes, detección y saltos",
          "zh-TW": "網路路徑的正反斜線與大小寫寫法在最近目錄、路徑辨識和跳轉中視為同一處",
        },
      },
    ],
  },
  {
    version: "1.55.1",
    date: "2026-12-31",
    title: {
      zh: "设置窗口按主题贴合左侧导航",
      en: "Settings window fits each theme's navigation rail",
      ja: "設定ウィンドウがテーマごとの左ナビに合わせて高さを調整",
      es: "La ventana de ajustes se adapta a la navegación de cada tema",
      "zh-TW": "設定視窗依主題貼合左側導覽",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "Fluent 2 左侧导航只保留 16px 短指示条，去掉重复竖线",
          en: "Fluent 2's rail keeps only the short 16 px selection bar, with no duplicate line",
          ja: "Fluent 2 の左ナビは 16px の短い選択バーだけを残し、重複した縦線を削除",
          es: "La barra lateral de Fluent 2 conserva solo el indicador corto de 16 px, sin la línea duplicada",
          "zh-TW": "Fluent 2 左側導覽只保留 16px 短指示條，去掉重複直線",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "移除左侧导航滚动到顶部和底部时的渐变遮罩",
          en: "Remove the gradient mask that faded the rail at the top and bottom edges",
          ja: "左ナビの上下端で表示されるグラデーションのマスクを削除",
          es: "Se elimina la máscara degradada al desplazar la barra lateral hasta arriba o abajo",
          "zh-TW": "移除左側導覽捲動到頂部與底部時的漸層遮罩",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "四套主题的设置窗口高度按各自左侧导航完整显示来设定",
          en: "Each theme's settings window height now fits its full navigation rail",
          ja: "4 テーマそれぞれの設定ウィンドウ高さを左ナビ全体が収まる高さに設定",
          es: "La altura de la ventana de ajustes se fija para mostrar completa la barra lateral de cada tema",
          "zh-TW": "四套主題的設定視窗高度依各自左側導覽完整顯示來設定",
        },
      },
    ],
  },
  {
    version: "1.55.0",
    date: "2026-12-31",
    title: {
      zh: "搜索框直接算 IPv4 子网",
      en: "Calculate IPv4 subnets in the search box",
      ja: "検索ボックスで IPv4 サブネットを計算",
      es: "Calcula subredes IPv4 en el buscador",
      "zh-TW": "搜尋框直接計算 IPv4 子網",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "输入 cidr 192.168.1.10/24 查看网络地址、广播地址与主机数",
          en: "Type cidr 192.168.1.10/24 to see the network address, broadcast address and usable hosts",
          ja: "cidr 192.168.1.10/24 と入力すると、ネットワークアドレス・ブロードキャストアドレス・利用可能ホスト数を表示",
          es: "Escribe cidr 192.168.1.10/24 para ver la dirección de red, la de difusión y los hosts disponibles",
          "zh-TW": "輸入 cidr 192.168.1.10/24 查看網路位址、廣播位址與可用主機數",
        },
      },
      {
        kind: "new",
        text: {
          zh: "右侧同时列出子网掩码、通配符掩码、可用地址范围与地址总数",
          en: "The preview also lists the subnet mask, wildcard mask, usable range and total addresses",
          ja: "右側にサブネットマスク・ワイルドカードマスク・利用可能アドレス範囲・総アドレス数も表示",
          es: "A la derecha también se muestran la máscara de subred, la máscara comodín, el rango utilizable y el total de direcciones",
          "zh-TW": "右側同時列出子網路遮罩、萬用字元遮罩、可用位址範圍與位址總數",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "仅 cidr 前缀触发；/31 与 /32 按点对点与单主机口径计算",
          en: "Only the cidr prefix triggers it, so slash queries stay unaffected; /31 and /32 follow point-to-point and single-host rules",
          ja: "cidr プレフィックスのみで起動し、スラッシュを含む通常の検索と衝突しません。/31 と /32 はポイントツーポイント・単一ホストとして計算",
          es: "Solo el prefijo cidr lo activa, sin chocar con búsquedas con barra; /31 y /32 siguen reglas de punto a punto y host único",
          "zh-TW": "僅 cidr 前綴觸發，避免與一般含斜線的查詢衝突；/31 與 /32 按點對點與單主機口徑計算",
        },
      },
    ],
  },
  {
    version: "1.54.0",
    date: "2026-12-31",
    title: {
      zh: "搜索框直接生成 UUID 和随机密码",
      en: "Generate UUIDs and random passwords in the search box",
      ja: "検索ボックスで UUID とランダムパスワードを生成",
      es: "Genera UUID y contraseñas aleatorias en el buscador",
      "zh-TW": "搜尋框直接產生 UUID 和隨機密碼",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "输入 uuid 生成 UUID v4，默认小写",
          en: "Type uuid for a UUID v4, lowercase by default",
          ja: "uuid と入力すると UUID v4 を生成（既定は小文字）",
          es: "Escribe uuid para generar un UUID v4, en minúsculas por defecto",
          "zh-TW": "輸入 uuid 產生 UUID v4，預設小寫",
        },
      },
      {
        kind: "new",
        text: {
          zh: "输入 pw 生成 20 位密码，加 4–128 指定长度",
          en: "Type pw for a 20-character password, or pw with 4–128 to set the length",
          ja: "pw で 20 文字のパスワードを生成、pw に 4–128 を付けると長さを指定",
          es: "Escribe pw para una contraseña de 20 caracteres, o pw con 4–128 para fijar la longitud",
          "zh-TW": "輸入 pw 產生 20 位密碼，加 4–128 指定長度",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "密码含大小写、数字与符号，随机源为系统加密接口",
          en: "Passwords mix upper, lower, digits and symbols from the system RNG",
          ja: "パスワードは大文字・小文字・数字・記号を含み、システムの暗号乱数を使用",
          es: "Las contraseñas mezclan mayúsculas, minúsculas, dígitos y símbolos del RNG del sistema",
          "zh-TW": "密碼含大小寫、數字與符號，隨機源為系統加密介面",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "生成结果复制时不写入剪贴板历史，也不落日志",
          en: "Copies from these tools skip clipboard history and logs",
          ja: "生成結果のコピーはクリップボード履歴とログに残らない",
          es: "Copiar estos resultados no entra en el historial del portapapeles ni en los registros",
          "zh-TW": "產生結果複製時不寫入剪貼簿歷史，也不留日誌",
        },
      },
    ],
  },
  {
    version: "1.53.0",
    date: "2026-12-31",
    title: {
      zh: "搜索框里能编解码、算摘要、解 JWT",
      en: "Encode, hash and decode JWTs right in the search box",
      ja: "検索ボックスでエンコード・ハッシュ・JWT 解読",
      es: "Codifica, calcula resúmenes y decodifica JWT en el buscador",
      "zh-TW": "搜尋框裡能編碼解碼、算摘要、解 JWT",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "b64 与 url 负责编码，b64d 与 urld 把内容还原",
          en: "b64 and url encode text; b64d and urld decode it back",
          ja: "b64 と url でエンコードし、b64d と urld で元に戻す",
          es: "b64 y url codifican el texto; b64d y urld lo decodifican",
          "zh-TW": "b64 與 url 負責編碼，b64d 與 urld 把內容還原",
        },
      },
      {
        kind: "new",
        text: {
          zh: "md5、sha1、sha256 算摘要，右侧同时列出三种结果",
          en: "md5, sha1 and sha256 return digests, all three listed on the right",
          ja: "md5・sha1・sha256 でダイジェストを計算し、右側に 3 種類を並べて表示",
          es: "md5, sha1 y sha256 calculan el resumen y muestran los tres a la derecha",
          "zh-TW": "md5、sha1、sha256 算摘要，右側同時列出三種結果",
        },
      },
      {
        kind: "new",
        text: {
          zh: "jwt 加空格粘贴令牌，离线解出 Header、Payload 与过期时间",
          en: "Paste a token after jwt to decode its header, payload and expiry offline",
          ja: "jwt の後にトークンを貼ると、ヘッダー・ペイロード・有効期限をオフラインで解読",
          es: "Pega un token tras jwt para decodificar cabecera, carga útil y caducidad sin conexión",
          "zh-TW": "jwt 加空格貼上權杖，離線解出 Header、Payload 與到期時間",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "工具结果排在应用建议前，实用工具里可整类关闭",
          en: "Tool results sit above app suggestions and can be switched off as a group",
          ja: "ツールの結果はアプリ候補より上に表示され、ユーティリティで一括オフにできる",
          es: "Los resultados de herramientas van por encima de las apps y se pueden apagar en bloque",
          "zh-TW": "工具結果排在應用建議前，實用工具裡可整類關閉",
        },
      },
    ],
  },
  {
    version: "1.52.0",
    date: "2026-12-31",
    title: {
      zh: "搜索框里能换算时间戳了",
      en: "Timestamp conversion right in the search box",
      ja: "検索ボックスでタイムスタンプを変換できるようになった",
      es: "Conversión de marcas de tiempo en el buscador",
      "zh-TW": "搜尋框裡能換算時間戳了",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "输入 10 位或 13 位时间戳，右侧列出本地时间、UTC 与 ISO",
          en: "Type a 10- or 13-digit epoch to see local time, UTC and ISO on the right",
          ja: "10 桁または 13 桁のタイムスタンプを入力すると、右側にローカル時刻・UTC・ISO を表示",
          es: "Escribe una marca de tiempo de 10 o 13 dígitos para ver hora local, UTC e ISO a la derecha",
          "zh-TW": "輸入 10 位或 13 位時間戳，右側列出本地時間、UTC 與 ISO",
        },
      },
      {
        kind: "new",
        text: {
          zh: "输入 2026-12-31 10:00 这样的日期时间，直接得到时间戳",
          en: "Type a date-time like 2026-12-31 10:00 to get its Unix time",
          ja: "2026-12-31 10:00 のような日時を入力すると、そのタイムスタンプを表示",
          es: "Escribe una fecha como 2026-12-31 10:00 para obtener su marca de tiempo",
          "zh-TW": "輸入 2026-12-31 10:00 這樣的日期時間，直接得到時間戳",
        },
      },
      {
        kind: "new",
        text: {
          zh: "回车复制主结果，右键菜单可分别复制各项；实用工具里可单独关闭",
          en: "Enter copies the main value, the context menu copies each field, and it has its own switch",
          ja: "Enter で主結果をコピー、右クリックメニューで各項目をコピー。ユーティリティで個別にオフにできる",
          es: "Intro copia el valor principal, el menú contextual copia cada campo y tiene su propio interruptor",
          "zh-TW": "Enter 複製主結果，右鍵選單可分別複製各項；實用工具裡可單獨關閉",
        },
      },
    ],
  },
  {
    version: "1.51.0",
    date: "2026-12-31",
    title: {
      zh: "设置窗口不再弹出浏览器右键菜单",
      en: "No more browser context menu in the settings window",
      ja: "設定ウィンドウにブラウザの右クリックメニューが出なくなった",
      es: "La ventana de ajustes ya no muestra el menú contextual del navegador",
      "zh-TW": "設定視窗不再彈出瀏覽器右鍵選單",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "设置窗口里点右键会弹出浏览器的刷新、打印菜单",
          en: "Right-clicking in the settings window popped up the browser's reload and print menu",
          ja: "設定ウィンドウで右クリックすると、ブラウザの更新・印刷メニューが出ていた",
          es: "Al hacer clic derecho en la ventana de ajustes salía el menú del navegador (recargar, imprimir)",
          "zh-TW": "設定視窗裡按右鍵會彈出瀏覽器的重新整理、列印選單",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "启动器里网格以外的空白处点右键也会弹出这个菜单",
          en: "Blank spots in the launcher, outside the grids, brought up the same menu",
          ja: "ランチャーのグリッド以外の余白でも同じメニューが出ていた",
          es: "Los huecos vacíos del lanzador también mostraban ese mismo menú",
          "zh-TW": "啟動器裡網格以外的空白處按右鍵也會彈出這個選單",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "现已关掉自带的这层菜单，应用自己的右键菜单不受影响",
          en: "The built-in menu is now off; the app's own right-click menus are unchanged",
          ja: "組み込みのこのメニューを無効にした。アプリ独自の右クリックメニューはそのまま",
          es: "Ese menú integrado ya está desactivado; los menús propios de la aplicación siguen igual",
          "zh-TW": "現已關掉內建的這層選單，應用程式自己的右鍵選單不受影響",
        },
      },
    ],
  },
  {
    version: "1.50.0",
    date: "2026-12-31",
    title: {
      zh: "网络文件夹里也能认出「当前位置」",
      en: "A network folder now reports where it is",
      ja: "ネットワークフォルダでも今いる場所を認識する",
      es: "Una carpeta de red ya indica su ubicación",
      "zh-TW": "網路資料夾裡也能認出「目前位置」",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "网络文件夹里打开对话框时，目录框认不出「当前位置」",
          en: "Inside a network folder, the dialog could not tell its current location",
          ja: "ネットワークフォルダ内のダイアログで「現在の場所」が読めなかった",
          es: "Dentro de una carpeta de red, el diálogo no sabía su ubicación",
          "zh-TW": "網路資料夾裡開啟對話框時，目錄框認不出「目前位置」",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "这个目录因此进不了最近目录，退上一级也没有起点",
          en: "So the folder never reached the recent list, and going up had no starting point",
          ja: "そのため最近の一覧に入らず、上の階層へ戻る起点も無かった",
          es: "Por eso no entraba en recientes y subir no tenía punto de partida",
          "zh-TW": "這個目錄因此進不了最近目錄，退回上一層也沒有起點",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "改按路径起头认位置，不再找冒号：网络路径整条没有冒号",
          en: "A location is now read from where the path starts, not by hunting a colon: network paths have none",
          ja: "場所をパスの起点で判定するようにした（ネットワークパスにコロンは無い）",
          es: "La ubicación se lee por dónde empieza la ruta, no por buscar dos puntos: las rutas de red no tienen",
          "zh-TW": "改按路徑起頭認位置，不再找冒號：網路路徑整條沒有冒號",
        },
      },
    ],
  },  {
    version: "1.49.0",
    date: "2026-12-30",
    title: {
      zh: "网络文件夹能进最近目录，也能跳过去",
      en: "Network folders now show up and can be jumped to",
      ja: "ネットワークフォルダを最近のフォルダに出し、移動できるようになった",
      es: "Las carpetas de red ya aparecen y se pueden abrir",
      "zh-TW": "網路資料夾能進最近目錄，也能跳過去",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "\\\\服务器\\共享 这类网络路径不再被丢掉，会进「最近访问的目录」",
          en: "\\\\server\\share paths are no longer dropped; they reach the recent folders list",
          ja: "\\\\サーバー\\共有 形式のパスが捨てられなくなり、最近のフォルダに出る",
          es: "Las rutas \\\\servidor\\recurso ya no se descartan y entran en recientes",
          "zh-TW": "\\\\伺服器\\共用 這類網路路徑不再被丟掉，會進「最近造訪的目錄」",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "输入或选中网络路径时确实跳到那台共享，不再被当成本机路径解析",
          en: "Typing or picking a network path jumps to the share instead of being resolved on the local disk",
          ja: "ネットワークパスを入力・選択すると共有へ移動する（ローカルの場所として解釈されなくなった）",
          es: "Escribir o elegir una ruta de red salta al recurso en vez de resolverse en el disco local",
          "zh-TW": "輸入或選取網路路徑時確實跳到該共用，不再被當成本機路徑解析",
        },
      },
    ],
  },
  {
    version: "1.48.0",
    date: "2026-12-29",
    title: {
      zh: "快速切换不再盖住属性窗口",
      en: "Quick Switch no longer covers properties dialogs",
      ja: "クイック切り替えがプロパティ画面を覆わなくなった",
      es: "El cambio rápido ya no tapa los cuadros de propiedades",
      "zh-TW": "快速切換不再蓋住屬性視窗",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "库属性页不再自动挂出快速切换（没有可输入的路径框），打开、保存对话框照旧",
          en: "Quick Switch no longer covers library properties sheets — they hold no path field; Open and Save dialogs still bring it up",
          ja: "ライブラリのプロパティ画面には出さない（入力できるパス欄がない）。開く・保存では従来どおり",
          es: "Ya no aparece en hojas de propiedades de bibliotecas (no hay campo de ruta); abrir y guardar siguen igual",
          "zh-TW": "媒體庫屬性頁不再自動掛出快速切換（沒有可輸入的路徑框），開啟、儲存對話框照舊",
        },
      },
    ],
  },
  {
    version: "1.47.0",
    date: "2026-12-28",
    title: {
      zh: "诊断日志真的会被截断",
      en: "The diagnostic log is actually capped now",
      ja: "診断ログが本当に切り詰められるようになった",
      es: "El registro de diagnóstico ahora sí se recorta",
      "zh-TW": "診斷日誌真的會被截斷",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "日志上限以前从未生效（声明 256 KB，实际涨到 6 MB），现在超限即清零",
          en: "The log cap never applied before (256 KB declared, 6 MB on disk); it now truncates when exceeded",
          ja: "ログ上限は以前まったく効いていなかった（256 KB の宣言に対し実測 6 MB）。超過時に切り詰める",
          es: "El límite no se aplicaba (256 KB declarados, 6 MB en disco); ahora se recorta al superarse",
          "zh-TW": "日誌上限以前從未生效（宣告 256 KB，實際漲到 6 MB），現在超限即清零",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "上限提到 2 MB，大约是这台机器一周的量，够把一次故障读回去",
          en: "The cap is now 2 MB — about a week on the reference machine, enough to read a fault back",
          ja: "上限は 2 MB。基準機で約 1 週間分にあたり、不具合を後から読むのに足りる",
          es: "El límite pasa a 2 MB, cerca de una semana en el equipo de referencia",
          "zh-TW": "上限提到 2 MB，大約是這台機器一週的量，夠把一次故障讀回去",
        },
      },
    ],
  },
  {
    version: "1.46.0",
    date: "2026-12-27",
    title: {
      zh: "判据按条数折算，过期的增量不再留着",
      en: "Gates scale with entry count; a stale delta is dropped",
      ja: "判定は件数で換算、古い差分は残さない",
      es: "Los umbrales escalan con las entradas; el delta obsoleto se descarta",
      "zh-TW": "判據按條數折算，過期的增量不再留著",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "文件变多后启动按条数折算，索引变大不算退步",
          en: "Startup is judged per entry, so a larger index is not called a regression",
          ja: "起動は件数あたりで判定し、索引が大きくなっても後退としない",
          es: "El arranque se mide por entrada, así que un índice mayor no cuenta como retroceso",
          "zh-TW": "檔案變多後啟動按條數折算，索引變大不算退步",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "启动日志写明重放多少条、每条约几微秒",
          en: "The start log reports how many records replay and the cost per record",
          ja: "起動ログに再生した件数と 1 件あたりのコストを書く",
          es: "El registro de arranque indica cuántas entradas se reaplican y su coste",
          "zh-TW": "啟動日誌寫明重放多少條、每條約幾微秒",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "对不上基准档的索引增量自动删除，不再每启动重读一遍",
          en: "A delta that does not match its base file is deleted, not re-read every start",
          ja: "基準ファイルと合わない差分は削除し、起動のたびに読み直さない",
          es: "Un delta que no encaja con su base se borra en vez de releerse en cada arranque",
          "zh-TW": "對不上基準檔的索引增量自動刪除，不再每啟動重讀一遍",
        },
      },
    ],
  },
  {
    version: "1.45.0",
    date: "2026-12-27",
    title: {
      zh: "写回按窗口追加，删目录不留残余",
      en: "Write-backs append per window; deleted folders leave nothing behind",
      ja: "書き戻しはウィンドウ単位で追記、フォルダ削除の残骸もなし",
      es: "Las escrituras se añaden por ventana y las carpetas borradas no dejan restos",
      "zh-TW": "寫回按視窗追加，刪目錄不留殘餘",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "每次静默写回追加一段，只写这一窗口的改动",
          en: "Each quiet write-back appends one segment of just that window's changes",
          ja: "静かな書き戻しはそのウィンドウの変更だけを 1 段落追記",
          es: "Cada escritura silenciosa añade un segmento solo con los cambios de esa ventana",
          "zh-TW": "每次靜默寫回追加一段，只寫這一視窗的改動",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "三窗口共 3.3 KB，每次写回仍是 3 毫秒",
          en: "Three windows cost 3.3 KB, still 3 ms each",
          ja: "3 ウィンドウで 3.3 KB、各回 3 ミリ秒のまま",
          es: "Tres ventanas cuestan 3.3 KB, aún 3 ms cada una",
          "zh-TW": "三視窗共 3.3 KB，每次寫回仍是 3 毫秒",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "改动过多的窗口直接整份写回，重放不拖慢下次启动",
          en: "A window that changes too much writes the whole file, so replay never slows the next start",
          ja: "変更が多すぎるウィンドウは全体を書き、次回起動の再生を重くしない",
          es: "Si una ventana cambia demasiado se escribe el archivo entero, para no alargar el arranque",
          "zh-TW": "改動過多的視窗直接整份寫回，重放不拖慢下次啟動",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "删除整棵目录时逐个记录，重启不留空壳",
          en: "Deleting a folder tree records every entry, so no ghosts survive a restart",
          ja: "フォルダごと削除したときは各項目を記録し、再起動後に残骸を残さない",
          es: "Al borrar una carpeta se registra cada entrada, sin restos tras reiniciar",
          "zh-TW": "刪除整棵目錄時逐個記錄，重啟不留空殼",
        },
      },
    ],
  },
  {
    version: "1.44.0",
    date: "2026-12-27",
    title: {
      zh: "索引只写改动，不再整份重写",
      en: "The index writes what changed, not the whole file",
      ja: "インデックスは差分だけを書き、全体を書き直さない",
      es: "El índice escribe solo los cambios, no el archivo entero",
      "zh-TW": "索引只寫改動，不再整份重寫",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "静默写回只写改动的路径，整份重写留给重建",
          en: "Quiet windows write only the changed paths; the whole file is for rebuilds",
          ja: "静かな書き戻しは変更されたパスだけを書き、全体書きは再構築時のみ",
          es: "Las ventanas tranquilas escriben solo las rutas cambiadas; el archivo completo queda para reconstrucciones",
          "zh-TW": "靜默寫回只寫改動的路徑，整份重寫留給重建",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "一次写回 16.6 MB / 405 毫秒 → 1.1 KB / 3 毫秒",
          en: "One write-back: 16.6 MB and 405 ms becomes 1.1 KB and 3 ms",
          ja: "1 回の書き戻しが 16.6 MB・405 ミリ秒から 1.1 KB・3 ミリ秒に",
          es: "Una escritura pasa de 16.6 MB y 405 ms a 1.1 KB y 3 ms",
          "zh-TW": "一次寫回 16.6 MB / 405 毫秒 → 1.1 KB / 3 毫秒",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "启动时把这些改动补回索引，结果与整份重写一致",
          en: "Startup replays those changes; the result matches a full rewrite",
          ja: "起動時にその差分を反映し、結果は全体書きと同じ",
          es: "El arranque aplica esos cambios y el resultado coincide con el archivo completo",
          "zh-TW": "啟動時把這些改動補回索引，結果與整份重寫一致",
        },
      },
    ],
  },
  {
    version: "1.43.0",
    date: "2026-12-27",
    title: {
      zh: "索引文件小 30%，启动再快一点",
      en: "A 30% smaller index, and a quicker start",
      ja: "インデックスファイルが 30% 小さく、起動も少し速く",
      es: "El índice pesa un 30% menos y el arranque es algo más rápido",
      "zh-TW": "索引檔案小 30%，啟動再快一點",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "索引文件 21.7 → 15.8 MB，落盘压缩级别提到 6",
          en: "The index file drops from 21.7 MB to 15.8 MB",
          ja: "インデックスファイルが 21.7 MB から 15.8 MB に",
          es: "El archivo del índice baja de 21.7 MB a 15.8 MB",
          "zh-TW": "索引檔案 21.7 → 15.8 MB，落盤壓縮級別提到 6",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "启动到能搜 287 → 272 毫秒",
          en: "A cold start reaches search in 272 ms, from 287",
          ja: "起動から検索可能まで 287 → 272 ミリ秒",
          es: "El arranque llega a buscar en 272 ms, antes 287",
          "zh-TW": "啟動到能搜 287 → 272 毫秒",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "占用读数先等机器闲下来再取，别的负载抢核时不算回退",
          en: "Footprint readings wait for an idle machine instead of blaming the build",
          ja: "占有率の計測はマシンが空くのを待ち、他の負荷を回帰と誤認しない",
          es: "La medición espera a que la máquina esté libre en vez de culpar a la versión",
          "zh-TW": "佔用讀數先等機器閒下來再取，別的負載搶核時不算回退",
        },
      },
    ],
  },
  {
    version: "1.42.0",
    date: "2026-12-27",
    title: {
      zh: "后台核对目录不再占 24 MB",
      en: "The directory check no longer holds 24 MB",
      ja: "ディレクトリ照合が 24 MB を抱え込まない",
      es: "La comprobación de carpetas ya no retiene 24 MB",
      "zh-TW": "後台核對目錄不再佔 24 MB",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "常驻内存回到 165.5 MB，上一版是 190.1 MB",
          en: "Private bytes are back to 165.5 MB, from 190.1 MB",
          ja: "常駐メモリは 190.1 MB から 165.5 MB に戻った",
          es: "La memoria privada vuelve a 165.5 MB, antes 190.1 MB",
          "zh-TW": "常駐記憶體回到 165.5 MB，上一版是 190.1 MB",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "后台核对目录时用的清单改成一整块路径加定长行，不再每目录存三份",
          en: "The background check keeps one packed path arena plus fixed rows instead of three copies per folder",
          ja: "バックグラウンド照合の一覧を、パス領域と固定長行にまとめ、フォルダごとに三つ持たない",
          es: "La comprobación guarda una sola zona de rutas y filas fijas, no tres copias por carpeta",
          "zh-TW": "後台核對目錄時用的清單改成一整塊路徑加定長列，不再每目錄存三份",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "启动到能搜 287 毫秒，与上一版持平",
          en: "A cold start reaches search in 287 ms, level with the last release",
          ja: "起動から検索可能まで 287 ミリ秒で、前版と同水準",
          es: "El arranque llega a buscar en 287 ms, igual que la versión anterior",
          "zh-TW": "啟動到能搜 287 毫秒，與上一版持平",
        },
      },
    ],
  },
  {
    version: "1.41.0",
    date: "2026-12-27",
    title: {
      zh: "启动到能搜：581 → 284 毫秒",
      en: "Searchable in 284 ms, down from 581",
      ja: "検索可能まで 581 → 284 ミリ秒",
      es: "Listo para buscar en 284 ms, antes 581",
      "zh-TW": "啟動到能搜：581 → 284 毫秒",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "启动到能搜 284 毫秒，上一版是 581 毫秒",
          en: "A cold start reaches search in 284 ms, down from 581 ms",
          ja: "コールドスタートから検索可能まで 284 ミリ秒（前版は 581 ミリ秒）",
          es: "El arranque en frío llega a buscar en 284 ms, antes 581 ms",
          "zh-TW": "啟動到能搜 284 毫秒，上一版是 581 毫秒",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "装载不再为每条的路径与名字逐条分配字符串，解压后端也换了",
          en: "The load no longer allocates a string per path and name, and the inflate backend changed",
          ja: "読み込み時にパスと名前ごとの文字列確保をやめ、伸張の実装も入れ替えた",
          es: "La carga ya no reserva una cadena por ruta y nombre, y cambió el motor de descompresión",
          "zh-TW": "裝載不再為每條的路徑與名字逐條配置字串，解壓後端也換了",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "索引文件直接映射读取，不再整份复制进内存",
          en: "The index file is read as a mapping instead of being copied into memory whole",
          ja: "索引ファイルをそのままマップして読み、丸ごとメモリに複製しない",
          es: "El índice se lee mapeado, sin copiarlo entero a memoria",
          "zh-TW": "索引檔直接映射讀取，不再整份複製進記憶體",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "索引格式没变，升级不重扫磁盘；文件约大 11%",
          en: "The index format is unchanged, so no rescan on upgrade; the file is about 11% larger",
          ja: "索引の形式は変わらず、更新時の再走査は不要。ファイルは約 11% 大きい",
          es: "El formato del índice no cambia y no hay reexploración al actualizar; el archivo es un 11% mayor",
          "zh-TW": "索引格式沒變，升級不重掃磁碟；檔案約大 11%",
        },
      },
    ],
  },
  {
    version: "1.40.0",
    date: "2026-12-27",
    title: {
      zh: "冷启动更快，索引更省",
      en: "A faster cold start, a smaller index",
      ja: "コールドスタートが速く、索引も小さく",
      es: "Arranque en frío más rápido e índice más pequeño",
      "zh-TW": "冷啟動更快，索引更省",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "冷启动快 150 ms：69 万条的查询表不再对已算好的哈希再哈希一遍",
          en: "A cold start is 150 ms faster: the 690k-entry lookup table no longer hashes a value that is already a hash",
          ja: "コールドスタートが 150 ms 短縮：69 万件の照合表が、計算済みのハッシュを再度ハッシュしない",
          es: "El arranque en frío tarda 150 ms menos: la tabla de 690 mil entradas ya no vuelve a aplicar hash a un valor que ya lo es",
          "zh-TW": "冷啟動快 150 ms：69 萬條的查詢表不再對已算好的雜湊再雜湊一遍",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "索引占用少 5 MB：名字长度的头从每条 10 字节压到 5 字节",
          en: "The index costs 5 MB less: the per-name length header drops from 10 bytes to 5",
          ja: "索引の占有が 5 MB 減：名前の長さ見出しを 1 件あたり 10 バイトから 5 バイトに",
          es: "El índice ocupa 5 MB menos: la cabecera de longitud por nombre baja de 10 bytes a 5",
          "zh-TW": "索引佔用少 5 MB：名字長度的頭從每條 10 位元組壓到 5 位元組",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "装载拆成四段记进日志：读文件、解压、装条目、建表各花多少一行看得出",
          en: "The load is timed in four phases and logged: read, inflate, pack entries and build the table each get a number",
          ja: "読み込みを 4 段階で計測して記録：読み出し、伸張、項目の格納、表の構築がそれぞれ一行で分かる",
          es: "La carga se mide en cuatro fases y queda en el registro: lectura, descompresión, empaquetado y tabla, cada una con su cifra",
          "zh-TW": "裝載拆成四段記進日誌：讀檔、解壓、裝條目、建表各花多少一行看得出",
        },
      },
    ],
  },
  {
    version: "1.39.0",
    date: "2026-12-27",
    title: {
      zh: "慢盘上的核对不再干等",
      en: "The check stops idling on a slow disk",
      ja: "遅いディスクで照合が待ち続けない",
      es: "La comprobación deja de esperar en un disco lento",
      "zh-TW": "慢盤上的核對不再乾等",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "片间等待按上一片实际走了多少自适应：慢区 5 s、中速 8 s、快区仍 15 s",
          en: "The wait between slices now follows what the last one cleared: 5 s in slow areas, 8 s in middling ones, still 15 s when fast",
          ja: "分割の間隔を直前の進み具合に合わせる：遅い領域は 5 秒、中くらいは 8 秒、速い所は従来どおり 15 秒",
          es: "La espera entre tramos sigue lo que avanzó el anterior: 5 s en zonas lentas, 8 s en intermedias y 15 s si va rápido",
          "zh-TW": "片間等待按上一片實際走了多少自適應：慢區 5 s、中速 8 s、快區仍 15 s",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "每次启动仍只付一片的 1.5 s：占空比不超过四分之一，启动耗时不变",
          en: "A start still pays only one 1.5 s slice; the duty cycle stays under a quarter and startup time is unchanged",
          ja: "起動時に払うのは従来どおり 1 分割の 1.5 秒だけ。稼働率は 4 分の 1 未満で、起動時間は変わりません",
          es: "Cada arranque sigue pagando solo un tramo de 1,5 s; el ciclo de trabajo queda por debajo de un cuarto y el arranque no cambia",
          "zh-TW": "每次啟動仍只付一片的 1.5 s：佔空比不超過四分之一，啟動耗時不變",
        },
      },
    ],
  },
  {
    version: "1.38.0",
    date: "2026-12-27",
    title: {
      zh: "启动不再替整个盘对账",
      en: "A start no longer audits a whole disk",
      ja: "起動時にディスク全体を照合しない",
      es: "Un arranque ya no audita un disco entero",
      "zh-TW": "啟動不再替整個盤對帳",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "核对改为按时间切片：每次启动最多 1.5 s，整圈 11.5 s 分 7 片",
          en: "The \"is this folder still there\" check is now sliced by time: at most 1.5 s per start, 11.5 s in 7 slices in all",
          ja: "「フォルダーが残っているか」の確認を時間で分割：1 回の起動で最大 1.5 秒、全体は 11.5 秒を 7 分割",
          es: "La comprobación de «¿sigue existiendo esta carpeta?» va por tramos de tiempo: 1,5 s por arranque, 11,5 s en 7 tramos",
          "zh-TW": "核對改為按時間切片：每次啟動最多 1.5 s，整圈 11.5 s 分 7 片",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "断点存本地，下次启动接着走；余下后台每 15 s 一片",
          en: "Each slice stores where it stopped, so the next start carries on; the rest runs in the background, one slice every 15 s",
          ja: "位置をローカルに保存し、次の起動は続きから。残りはバックグラウンドで 15 秒ごとに 1 分割",
          es: "Cada tramo guarda dónde se quedó y el siguiente arranque continúa; el resto va en segundo plano, un tramo cada 15 s",
          "zh-TW": "斷點存本地，下次啟動接著走；餘下後台每 15 s 一片",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "每日完整对账照旧，跑完把断点归零，切片只让删除更早消失",
          en: "The daily full pass is unchanged and resets the cursor when it ends, so slicing only makes deletions vanish sooner",
          ja: "毎日の完全照合は従来どおりで、終わると位置をリセット。分割は削除の反映を早めるだけです",
          es: "La pasada completa diaria no cambia y reinicia el cursor al terminar, así que los tramos solo adelantan las eliminaciones",
          "zh-TW": "每日完整對帳照舊，跑完把斷點歸零，切片只讓刪除更早消失",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修掉并行核对把「第 i 段」切成「i 段到尾」：6 线程各扫全量、短清单越界",
          en: "Fixed duplicated work in the parallel check: \"chunk i\" meant \"chunk i to the end\", so six threads each walked everything and a short list went out of bounds",
          ja: "並列確認の重複を修正：「i 番目の分割」が「i 番目から末尾」になっていて、6 スレッドが全体を走査し、短いリストでは範囲外参照に",
          es: "Corregido el trabajo duplicado en la comprobación en paralelo: «el tramo i» era «del tramo i al final», así que seis hilos recorrían todo y una lista corta se salía de rango",
          "zh-TW": "修掉並行核對把「第 i 段」切成「i 段到尾」：6 執行緒各掃全量、短清單越界",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "USN 日志只捞删除路径已实测否掉：非特权无文件名、C: 只留 4.9 小时",
          en: "Taking only the deleted paths from the USN journal was measured and dropped: unprivileged records carry no name, and C: keeps 4.9 hours",
          ja: "USN ジャーナルから削除パスだけ取る案は実測で却下：非特権では名前が無く、C: は 4.9 時間分のみ",
          es: "Tomar del diario USN solo las rutas borradas se midió y se descartó: sin privilegios no hay nombre y C: guarda 4,9 horas",
          "zh-TW": "USN 日誌只撈刪除路徑已實測否掉：非特權無檔名、C: 只留 4.9 小時",
        },
      },
    ],
  },
  {
    version: "1.37.0",
    date: "2026-12-27",
    title: {
      zh: "删掉的东西，索引里也不留",
      en: "Gone on disk means gone from the index",
      ja: "消したものは索引からも消える",
      es: "Lo que ya no existe tampoco está en el índice",
      "zh-TW": "刪掉的東西，索引裡也不留",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "关闭期间删掉的目录不再留在索引里，搜索结果不再指向空位置",
          en: "Folders deleted while the app was closed no longer stay in the index, so a result cannot point at a path that is gone",
          ja: "アプリ終了中に削除したフォルダーが索引に残らなくなり、存在しない場所を指す検索結果が出なくなります",
          es: "Las carpetas borradas con la aplicación cerrada ya no se quedan en el índice, así que ningún resultado apunta a una ruta inexistente",
          "zh-TW": "關閉期間刪掉的目錄不再留在索引裡，搜尋結果不再指向空位置",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "每次启动后台核对一遍：目录还在不在，不在就整棵去掉，不挡首屏",
          en: "Every start checks in the background whether each folder is still there, and drops the ones that are gone, off the first-paint path",
          ja: "起動のたびにバックグラウンドで各フォルダーが残っているかを確かめ、消えたものは一式まとめて外します。初期表示は妨げません",
          es: "Cada arranque comprueba en segundo plano si cada carpeta sigue existiendo y quita las que ya no están, sin retrasar la primera pantalla",
          "zh-TW": "每次啟動在背景核對一遍：目錄還在不在，不在就整棵去掉，不擋首屏",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "名字正文压缩已量到上限：最多省 4.9 MB，不到门槛，不做",
          en: "Compressing the name text was measured to its ceiling: 4.9 MB at best, below the bar, so it is not done",
          ja: "名前本文の圧縮は上限まで測定済み。最大 4.9 MB で基準に届かないため行いません",
          es: "La compresión del texto de los nombres se midió hasta su techo: 4,9 MB como máximo, por debajo del umbral, así que no se hace",
          "zh-TW": "名字正文壓縮已量到上限：最多省 4.9 MB，不到門檻，不做",
        },
      },
    ],
  },
  {
    version: "1.36.0",
    date: "2026-12-26",
    title: {
      zh: "索引再瘦一遍",
      en: "A leaner index",
      ja: "索引をもう一段軽く",
      es: "Un índice aún más ligero",
      "zh-TW": "索引再瘦一遍",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "索引结构 105.5 → 91.9 MB，父目录改存号、名字收进 arena",
          en: "Index structures drop from 105.5 MB to 91.9 MB: entries point at their folder with a number, names live in one arena",
          ja: "索引の構造が 105.5 MB から 91.9 MB に：各項目は親フォルダーを番号で指し、名前は 1 本のアリーナに",
          es: "La estructura del índice baja de 105,5 MB a 91,9 MB: cada entrada apunta a su carpeta con un número y los nombres viven en una sola arena",
          "zh-TW": "索引結構 105.5 → 91.9 MB，父目錄改存號、名字收進 arena",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "主进程私有 197.5 → 149.1 MB，合计 337.5 → 286.8",
          en: "Private memory in the main process falls from 197.5 MB to 149.1 MB; 337.5 MB to 286.8 MB in total",
          ja: "メイン プロセスのプライベート メモリは 197.5 MB から 149.1 MB に、合計は 337.5 MB から 286.8 MB に",
          es: "La memoria privada del proceso principal baja de 197,5 MB a 149,1 MB y el total de 337,5 MB a 286,8 MB",
          "zh-TW": "主行程私有記憶體 197.5 → 149.1 MB，合計私有 337.5 → 286.8 MB",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "启动没变慢：索引就绪 744 / 780 / 750 ms（中位 750）",
          en: "Startup is not slower: the index is ready in 744 / 780 / 750 ms, median 750",
          ja: "起動は遅くなっていません：索引の準備は 744 / 780 / 750 ms（中央値 750）",
          es: "El arranque no se hace más lento: el índice está listo en 744 / 780 / 750 ms, mediana 750",
          "zh-TW": "啟動沒變慢：索引就緒三次 744 / 780 / 750 ms（中位 750）",
        },
      },
    ],
  },  {
    version: "1.35.0",
    date: "2026-12-26",
    title: {
      zh: "索引里的路径，只存一份",
      en: "One copy of each path",
      ja: "索引のパスは一度だけ",
      es: "Una sola copia de cada ruta",
      "zh-TW": "索引裡的路徑，只存一份",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "索引结构 188.7 → 105.5 MB，主进程少占约 83 MB",
          en: "The index's structures drop from 188.7 MB to 105.5 MB, about 83 MB less private memory in the main process",
          ja: "索引の構造は 188.7 MB から 105.5 MB に減り、メイン プロセスのプライベート メモリが約 83 MB 減ります",
          es: "Las estructuras del índice bajan de 188,7 MB a 105,5 MB: unos 83 MB menos de memoria privada en el proceso principal",
          "zh-TW": "索引結構 188.7 → 105.5 MB，主行程少佔約 83 MB",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "同一目录的文件共用一份父目录，不再各存一整条路径",
          en: "Files in one folder share a single copy of that folder instead of each carrying a full path",
          ja: "同じフォルダーのファイルは親フォルダーを共有し、それぞれが完全なパスを持たなくなります",
          es: "Los archivos de una carpeta comparten una sola copia de esa carpeta en lugar de llevar cada uno una ruta completa",
          "zh-TW": "同一目錄的檔案共用一份父目錄，不再各存一整條路徑",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "落盘格式不变不重扫磁盘；重建共享按段并行，索引就绪仍约 0.7 s",
          en: "The on-disk format is unchanged, so an upgrade never re-walks the disks; folders are shared per segment in parallel, and the index is still ready in about 0.7 s",
          ja: "保存形式は変わらず、ディスクを走査し直すこともありません。親フォルダーの共有はセグメントごとに並列で行い、索引の準備は従来どおり約 0.7 秒です",
          es: "El formato en disco no cambia y la actualización no vuelve a recorrer los discos; las carpetas se comparten por segmentos en paralelo y el índice sigue listo en unos 0,7 s",
          "zh-TW": "落盤格式不變不重掃磁碟；重建共享按段並行，索引就緒仍約 0.7 s",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "路径匹配改在目录与名字两段上做，命中不变、全扫少一次拼接",
          en: "Path matching now works on the folder and the name separately: the same hits, without assembling a path per entry",
          ja: "パスの照合はフォルダーと名前の二つに分けて行います。結果は同じで、項目ごとにパスを組み立てません",
          es: "La coincidencia de rutas trabaja ahora sobre la carpeta y el nombre por separado: los mismos resultados, sin montar una ruta por entrada",
          "zh-TW": "路徑比對改在目錄與名稱兩段上做，命中不變、全掃少一次拼接",
        },
      },
    ],
  },
  {
    version: "1.34.0",
    date: "2026-12-26",
    title: {
      zh: "索引那 190 MB，先量清楚",
      en: "The index's 190 MB, itemised first",
      ja: "索引の 190 MB を、まず内訳に",
      es: "Los 190 MB del índice, primero desglosados",
      "zh-TW": "索引那 190 MB，先量清楚",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "索引占用按结构出账：条目、路径、尾表、路径表、目录池各一行",
          en: "The index's memory is now reported by structure: entries, paths, tails, path map and directory pool, one line each",
          ja: "索引のメモリを構造ごとに表示します。エントリ・パス・末尾表・パス表・ディレクトリ プールが一行ずつ並びます",
          es: "La memoria del índice se informa por estructura: entradas, rutas, colas, tabla de rutas y fondo de directorios, una línea cada uno",
          "zh-TW": "索引佔用按結構出帳：項目、路徑、尾表、路徑表、目錄池各一行",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "路径索引表改用 64 位哈希键，读回时用条目路径复核，省约 7 MB",
          en: "The path map is keyed by a 64-bit hash and verified against the entry's path on read, saving about 7 MB",
          ja: "パス表のキーを 64 ビット ハッシュに変え、読み出し時にエントリのパスで照合します。約 7 MB 減ります",
          es: "La tabla de rutas usa una clave hash de 64 bits y se verifica contra la ruta de la entrada al leer, unos 7 MB menos",
          "zh-TW": "路徑索引表改用 64 位元雜湊鍵，讀回時用項目路徑複核，省約 7 MB",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "装载索引时先放掉解压缓冲，峰值少占约 20 MB",
          en: "The decompression buffer is released before the path map is built, cutting about 20 MB off the loading peak",
          ja: "索引の読み込み時に解凍バッファを先に解放し、ピーク使用量を約 20 MB 減らしました",
          es: "El búfer de descompresión se libera antes de construir la tabla de rutas, unos 20 MB menos en el pico de carga",
          "zh-TW": "裝載索引時先放掉解壓緩衝，峰值少佔約 20 MB",
        },
      },
      {
        kind: "new",
        text: {
          zh: "每次装载在运行日志里留一行结构账单与进程私有占用，涨了能直接看出来",
          en: "Every index load now leaves one line in the run log with the structural bill and the process's private bytes, so a regression is visible without a profiler",
          ja: "索引を読み込むたびに、構造の内訳とプロセスのプライベート バイト数を実行ログに一行残します。増えたらすぐ分かります",
          es: "Cada carga del índice deja una línea en el registro con el desglose estructural y los bytes privados del proceso, para ver cualquier aumento sin perfilador",
          "zh-TW": "每次裝載在執行日誌裡留一行結構帳單與進程私有佔用，漲了能直接看出來",
        },
      },
    ],
  },
  {
    version: "1.33.0",
    date: "2026-12-26",
    title: {
      zh: "网页那一半，做成开关",
      en: "The web half, as a switch",
      ja: "Web 側のぶんを、スイッチに",
      es: "La mitad web, como interruptor",
      "zh-TW": "網頁那一半，做成開關",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "新增「低占用模式」：关硬件加速，常驻少约 30 MB，默认关闭、重启后生效",
          en: "New low-memory mode: turns off hardware acceleration for the web layer for roughly 30 MB less at rest; scrolling and transitions are drawn by the CPU instead. Off by default, applies after a restart",
          ja: "「低メモリモード」を追加しました。Web 側のハードウェア アクセラレーションを切ると常駐が 30 MB ほど減り、代わりにスクロールとトランジションは CPU が描きます。既定はオフ、再起動後に反映されます",
          es: "Nuevo modo de bajo consumo: desactiva la aceleración por hardware de la capa web y ahorra unos 30 MB en reposo; el desplazamiento y las transiciones pasan a dibujarse con la CPU. Apagado de serie, se aplica al reiniciar",
          "zh-TW": "新增「低佔用模式」：關掉網頁層的硬體加速，常駐少 30 MB 左右，代價是捲動與過渡改由 CPU 繪製，預設關閉、重啟後生效",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "网页进程占用按角色拆开：浏览器、渲染、GPU、网络与缓存、崩溃上报各一行",
          en: "The web-side reading is now split by role: browser, renderer, GPU, network and storage, crash reporting, one line each — and only the GPU one can move",
          ja: "Web 側の使用量を役割ごとに分けました。ブラウザ・レンダラ・GPU・ネットワークとキャッシュ・クラッシュ報告が一行ずつ並び、動かせるのは GPU のぶんだけだと分かります",
          es: "La lectura del lado web se separa por rol: navegador, renderizador, GPU, red y caché, informes de fallos, una línea cada uno; solo la GPU se puede mover",
          "zh-TW": "網頁進程的佔用讀數按角色拆開：瀏覽器、渲染、GPU、網路與快取、當機回報各自一行，能動的只有 GPU 那一塊",
        },
      },
    ],
  },
  {
    version: "1.32.0",
    date: "2026-12-26",
    title: {
      zh: "起步不排队，条目收成一条",
      en: "No queue at start, one block per entry",
      ja: "起動で待たない、項目は一まとめ",
      es: "Sin cola al arrancar, una pieza por entrada",
      "zh-TW": "起步不排隊，條目收成一條",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "索引装载与窗口创建同时开工：能搜的那一刻取两者较慢的一个，不再把两段相加",
          en: "The index loads while the window is being created: searchable is now the slower of the two, not their sum",
          ja: "索引の読み込みとウィンドウ生成を同時に始めます。検索できる時刻は遅いほうに合わせ、二つの合計を待ちません",
          es: "El índice se carga mientras se crea la ventana: poder buscar tarda lo que el más lento, no la suma de ambos",
          "zh-TW": "索引裝載與視窗建立同時開工：能搜的那一刻取兩者較慢的一個，不再把兩段相加",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "每条索引从 128 字节收到 56 字节：名字、小写与拼音合成一条，常驻跟着降",
          en: "Each index entry went from 128 bytes to 56: name, lowercased name, extension and pinyin now share one block, and the resident footprint drops with it",
          ja: "索引 1 件あたり 128 バイトを 56 バイトにしました。名前・小文字名・拡張子・ピンインを一まとめにし、常駐メモリが減ります",
          es: "Cada entrada del índice pasó de 128 a 56 bytes: nombre, nombre en minúsculas, extensión y pinyin comparten un bloque, y baja el consumo residente",
          "zh-TW": "每條索引從 128 位元組收到 56 位元組：名字、小寫名、後綴與拼音合成一條，常駐佔用隨之下降",
        },
      },
      {
        kind: "new",
        text: {
          zh: "占用有了发版前量具：主进程与网页进程一起量，空闲占用涨过基线就见红",
          en: "A footprint gauge before every release: the app process and its web processes are measured together, and idle usage above the baseline turns red",
          ja: "発版前の占有量を測る道具を用意しました。本体と Web 側のプロセスをまとめて測り、アイドル時の使用量が基準を超えれば赤になります",
          es: "Una medida de consumo antes de cada versión: se mide el proceso de la app junto con los de la web, y el uso en reposo por encima de la base se marca en rojo",
          "zh-TW": "佔用有了發版前量具：主進程與網頁進程一起量，閒置佔用漲過基準就見紅",
        },
      },
    ],
  },
  {
    version: "1.31.0",
    date: "2026-12-26",
    title: {
      zh: "断点那一帧",
      en: "The frame at the breakpoint",
      ja: "境目に落ちる一コマ",
      es: "El fotograma del umbral",
      "zh-TW": "斷點那一幀",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "拖窄窗口时，预览条不再先缩到一半再收：跨过断点的那一帧就已经在收着让位",
          en: "Narrowing the window no longer shows the preview strip half-shrunk before it starts closing: the frame that crosses the breakpoint is already the strip giving way",
          ja: "ウィンドウを狭くしたとき、プレビュー欄が半分縮んでから収まることはなくなりました。境目を越える一コマ目から、すでに場所を譲っています",
          es: "Al estrechar la ventana, la franja de vista previa ya no aparece a medio encoger antes de cerrarse: el fotograma que cruza el umbral ya está cediendo el sitio",
          "zh-TW": "拖窄視窗時，預覽條不再先縮到一半再收：跨過斷點的那一幀就已經在收著讓位",
        },
      },
    ],
  },
  {
    version: "1.30.1",
    date: "2026-12-26",
    title: {
      zh: "槽与表同尺",
      en: "Slot and panel, one size",
      ja: "受け皿と中身を同じ寸法に",
      es: "Ranura y panel, misma medida",
      "zh-TW": "槽與表同尺",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "预览放在底部时，条右侧的打开 / 定位 / 收起被裁掉了；面板现在跟着让位槽满格",
          en: "With the preview docked at the bottom, the open / reveal / collapse actions on the right were being clipped; the panel now fills its slot exactly",
          ja: "プレビューを下部に置いたとき、右端の「開く／場所を表示／たたむ」が切れていました。パネルが受け皿にぴったり収まるようになりました",
          es: "Con la vista previa abajo, los botones de abrir, ubicar y plegar quedaban recortados; ahora el panel ocupa exactamente su ranura",
          "zh-TW": "預覽放在底部時，條右側的開啟 / 定位 / 收起被裁掉了；面板現在跟著讓位槽滿格",
        },
      },
    ],
  },
  {
    version: "1.30.0",
    date: "2026-12-26",
    title: {
      zh: "让位与两拍",
      en: "Yielding, and two beats",
      ja: "場所を譲るとき、二拍のとき",
      es: "Ceder espacio y dos tiempos",
      "zh-TW": "讓位與兩拍",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "窗口拖窄时预览面板收着让位，列表逐帧跟着变宽",
          en: "Narrowing the window now closes the preview panel over a beat and lets the list grow with it, instead of the column vanishing in one frame",
          ja: "ウィンドウを狭くすると、プレビュー欄は一拍かけて幅を譲り、一覧がそれに合わせて広がります。一瞬で消えることはありません",
          es: "Al estrechar la ventana, el panel de vista previa cede su ancho con un compás y la lista crece acompañándolo, en vez de desaparecer de golpe",
          "zh-TW": "視窗拖窄時預覽面板收著讓位，列表逐幀跟著變寬",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "设置页的分组行也有了入拍：指针扫过不再整行硬切",
          en: "Rows in settings now bring their hover fill in over the beat instead of switching colour under the pointer",
          ja: "設定画面の行も、ホバーの色が一拍で入るようになりました。ポインタが通っても一瞬で切り替わりません",
          es: "Las filas de ajustes introducen su color al pasar el puntero con el compás, en vez de cambiar de golpe",
          "zh-TW": "設定頁的分組行也有了入拍：指標掃過不再整行硬切",
        },
      },
    ],
  },
  {
    version: "1.29.0",
    date: "2026-12-26",
    title: {
      zh: "关第二次就立刻关",
      en: "Second close, close now",
      ja: "二度目の「閉じる」はすぐ閉じる",
      es: "Segundo cierre, cierre inmediato",
      "zh-TW": "關第二次就立刻關",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "退场还在走时又点了一次同一入口：这一层立刻关掉，不等剩余节拍",
          en: "Clicking the same entrance again while it is leaving now closes it at once instead of waiting out the rest of the beat",
          ja: "退出の途中でもう一度同じ入口を押すと、残りのテンポを待たずにその場で閉じます",
          es: "Volver a pulsar la misma entrada mientras se está cerrando la cierra al instante, sin esperar el resto del compás",
          "zh-TW": "退場還在走時又點了一次同一入口：這一層立刻關掉，不等剩餘節拍",
        },
      },
    ],
  },
  {
    version: "1.28.0",
    date: "2026-12-26",
    title: {
      zh: "同一格换内容",
      en: "Same cell, new content",
      ja: "同じ枠の中身が入れ替わるとき",
      es: "Mismo hueco, contenido nuevo",
      "zh-TW": "同一格換內容",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "切面板时旧面板留在格里淡走，新面板接着进来",
          en: "Switching panels keeps the old one fading in its cell while the new one comes in, instead of a blank beat between them",
          ja: "パネルを切り替えるとき、前のパネルはその枠の中で薄れて消え、次のパネルが続けて入ります。間が空白になりません",
          es: "Al cambiar de panel, el anterior se desvanece en su hueco mientras entra el siguiente, sin un compás en blanco entre ambos",
          "zh-TW": "切面板時舊面板留在格裡淡走，新面板接著進來",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "筛选时保留下来的结果行不再重建，滚动位置也不跳",
          en: "Rows that survive a filter are no longer rebuilt, and the scroll position stays put",
          ja: "絞り込みで残った行は作り直されず、スクロール位置も飛びません",
          es: "Las filas que sobreviven a un filtro ya no se reconstruyen, y la posición de desplazamiento se mantiene",
          "zh-TW": "篩選時保留下來的結果列不再重建，捲動位置也不跳",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "预览换字段时下半块从原处滑到新位，不再一帧顶走",
          en: "When the preview swaps fields, the lower block slides from where it was to its new place instead of snapping there",
          ja: "プレビューの項目が変わるとき、下側の塊は元の位置から新しい位置へ滑ります。一瞬で飛ぶことはありません",
          es: "Cuando la vista previa cambia de campo, el bloque inferior se desliza desde donde estaba hasta su nueva posición, sin saltar",
          "zh-TW": "預覽換欄位時下半塊從原處滑到新位，不再一幀頂走",
        },
      },
    ],
  },
  {
    version: "1.27.0",
    date: "2026-12-26",
    title: {
      zh: "三处交接",
      en: "Three hand-overs",
      ja: "三つの引き継ぎ",
      es: "Tres relevos",
      "zh-TW": "三處交接",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "设置页切页时旧页留一张影子淡走，中间不再空一格",
          en: "Switching settings pages keeps the outgoing page on stage while it fades, so the column is never empty between the two",
          ja: "設定ページを切り替えるとき、前のページは薄れて消えるまで残るので、途中で空白になりません",
          es: "Al cambiar de página en ajustes, la página que sale se desvanece en su sitio y la columna no queda vacía entre las dos",
          "zh-TW": "設定頁切頁時舊頁留一張影子淡走，中間不再空一格",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "一次性提示换字时宽度跟同一拍走，药丸不再一帧弹开或收进",
          en: "A replaced toast now grows or shrinks over the same beat as its words, instead of snapping its width in one frame",
          ja: "一時的な通知の文言が変わるとき、幅も同じ一拍で伸び縮みします。一瞬で跳ねることはありません",
          es: "Un aviso reemplazado ajusta su ancho en el mismo compás que sus palabras, sin saltar de golpe en un fotograma",
          "zh-TW": "一次性提示換字時寬度跟同一拍走，藥丸不再一幀彈開或收進",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "入场没走完就关掉的浮层，从当前位置接着退，不再先跳回满不透明",
          en: "A layer closed before it has finished arriving now leaves from where it is, instead of brightening back to full first",
          ja: "入場が終わる前に閉じた層は、その場から退出します。先に不透明へ戻って光ることはありません",
          es: "Una capa cerrada antes de terminar de entrar se va desde donde está, sin volver antes a opacidad completa",
          "zh-TW": "入場沒走完就關掉的浮層，從目前位置接著退，不再先跳回滿不透明",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "门禁加第十类：两拍之间不留空格，切页、换字、退场都有据可查",
          en: "The gate gains a tenth class — no empty gap between two beats — covering page swaps, replaced words and exits",
          ja: "ゲートに十番目の分類を追加。二つの拍の間に空白を残さないことを、ページ切り替え・文言変更・退出で検査します",
          es: "La puerta de calidad suma una décima clase: sin huecos entre dos compases, en cambios de página, textos reemplazados y salidas",
          "zh-TW": "門禁加第十類：兩拍之間不留空格，切頁、換字、退場都有據可查",
        },
      },
    ],
  },
  {
    version: "1.26.0",
    date: "2026-12-26",
    title: {
      zh: "三组曲线，一次接管",
      en: "Three curves, one takeover",
      ja: "三つの曲線、ひとつの引き継ぎ",
      es: "Tres curvas, una toma",
      "zh-TW": "三組曲線，一次接管",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "切面板被打断时从当前位置接着走，不再闪回全透明重来",
          en: "An interrupted panel switch resumes from where it was, instead of flashing back to invisible and starting over",
          ja: "途中で切り替えたパネルは、いた位置から続きます。透明に戻って最初からやり直すことはありません",
          es: "Un cambio de panel interrumpido continúa desde donde estaba, en vez de volver a invisible y empezar de nuevo",
          "zh-TW": "切面板被打斷時從目前位置接著走，不再閃回全透明重來",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "退场改走自己的曲线：前慢后快走掉，不再和入场共用一条",
          en: "Exits get their own curve — slow to start, quick to leave — instead of sharing the entry S-curve",
          ja: "退出は専用の曲線になりました。ゆっくり離れ、すばやく消えます。入場と同じ S 字は使いません",
          es: "Las salidas tienen su propia curva: arrancan despacio y se van rápido, sin compartir la S de entrada",
          "zh-TW": "退場改走自己的曲線：前慢後快走掉，不再和入場共用一條",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "收藏条收起先淡完再收条，文字不再被切断半截",
          en: "The favourites strip fades out before it folds, so the label is never cut in half",
          ja: "お気に入りの帯は、消えてから畳みます。文字が途中で切れることはありません",
          es: "La franja de favoritos se desvanece antes de plegarse, así la etiqueta nunca queda cortada",
          "zh-TW": "收藏條收起先淡完再收條，文字不再被切斷半截",
        },
      },
      {
        kind: "new",
        text: {
          zh: "门禁第九类：退场曲线与打断接管一起查，两处反证已过",
          en: "A ninth gate class covers exit curves and interrupted takeovers in one pass",
          ja: "ゲートに第九類を追加：退出の曲線と途中の引き継ぎをまとめて検査します",
          es: "Nueva novena clase de puerta: revisa curvas de salida y tomas interrumpidas de una vez",
          "zh-TW": "門禁第九類：退場曲線與打斷接管一起查，兩處反證已過",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "节拍从 6 档增到 7 档，曲线从 3 种增到 4 种",
          en: "Beats go from 6 steps to 7, curves from 3 kinds to 4",
          ja: "テンポは 6 段から 7 段へ、曲線は 3 種から 4 種へ",
          es: "Los tiempos pasan de 6 pasos a 7 y las curvas de 3 tipos a 4",
          "zh-TW": "節拍從 6 檔增到 7 檔，曲線從 3 種增到 4 種",
        },
      },
    ],
  },
  {
    version: "1.25.0",
    date: "2026-12-26",
    title: {
      zh: "数一遍，也筛一下",
      en: "Count it, filter it",
      ja: "数えて、絞り込む",
      es: "Contar y filtrar",
      "zh-TW": "數一遍，也篩一下",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "收藏夹那条不再整条消失：查询开始收起、清空展开，结果列表不再一帧跳 80 px",
          en: "The favourites strip no longer vanishes: it folds when a query starts and unfolds when cleared, so the list stops jumping 80 px in one frame",
          ja: "お気に入りの帯は消えなくなりました。検索を始めると畳み、消すと開きます。一覧が一フレームで 80 px 跳ねることはありません",
          es: "La franja de favoritos ya no desaparece: se recoge al buscar y se despliega al vaciar, así la lista deja de saltar 80 px en un fotograma",
          "zh-TW": "收藏夾那條不再整條消失：查詢開始收合、清空展開，結果列表不再一幀跳 80 px",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "收藏数量换数时落位，不再数字变了却什么都没动",
          en: "The favourites count settles when it changes, instead of swapping with nothing moving",
          ja: "お気に入りの件数は、数が変わると着地します。何も動かず数字だけ入れ替わることはありません",
          es: "El recuento de favoritos se asienta al cambiar, en vez de intercambiarse sin que nada se mueva",
          "zh-TW": "收藏數目換數時落位，不再數字變了卻什麼都沒動",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "设置页清单计数常驻筛选行右侧，无筛选词时收起，工具行不再跳",
          en: "The settings list count keeps its place in the filter row: folded with no needle, so the toolbar stops reflowing",
          ja: "設定の一覧件数は絞り込み行の右側に常駐します。検索語がなければ畳むので、道具行が跳ねなくなりました",
          es: "El recuento de la lista en ajustes se queda en la fila de filtro: plegado sin término, la barra deja de reflowear",
          "zh-TW": "設定頁清單計數常駐篩選行右側，無篩選詞時收合，工具列不再跳",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "索引页两处计数（已启用 m/n、共 n 项）开关一动也落位",
          en: "“Enabled m/n” and “n items” on the index page settle when a switch flips",
          ja: "索引ページの「m/n 有効」「n 件」も、スイッチを動かすと着地します",
          es: "«Activados m/n» y «n elementos» en la página de índice se asientan al mover un interruptor",
          "zh-TW": "索引頁兩處計數（已啟用 m/n、共 n 項）開關一動也落位",
        },
      },
      {
        kind: "new",
        text: {
          zh: "门禁加第八类：横在内容流里的条不得条件渲染，只能常驻收放",
          en: "A new eighth gate class: strips that sit in the content flow may not be conditionally rendered, only folded in place",
          ja: "ゲートに第八類を追加：内容の流れに横たわる帯は条件付きレンダリングを禁じ、常駐して畳むことを求めます",
          es: "Nueva octava clase de puerta: las franjas que viven en el flujo del contenido no pueden renderizarse condicionalmente, solo plegarse en su sitio",
          "zh-TW": "門禁加第八類：橫在內容流裡的條不得條件渲染，只能常駐收放",
        },
      },
    ],
  },
  {
    version: "1.24.0",
    date: "2026-12-26",
    title: {
      zh: "同一个位置，换了一份内容",
      en: "Same place, new content",
      ja: "同じ場所で、中身だけ入れ替わる",
      es: "El mismo sitio, otro contenido",
      "zh-TW": "同一個位置，換了一份內容",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "用方向键换一行时，预览面板的姓名、类型、大小、路径整块落位，不再一帧变字",
          en: "Moving down the list replaces the preview's name, type, size and path as a block that settles, not as text that changes between two frames",
          ja: "カーソルで行を移すと、プレビューの名前・種類・サイズ・パスが一まとまりで着地します。二つのフレームの間で文字だけ入れ替わることはありません",
          es: "Al cambiar de fila, el nombre, el tipo, el tamaño y la ruta de la vista previa entran como un bloque que se asienta, no como texto que cambia entre dos fotogramas",
          "zh-TW": "用方向鍵換一行時，預覽面板的名稱、類型、大小、路徑整塊落位，不再一幀變字",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "快速切换的分组标题在换目录、开关查询时同样落位，标题不是屏幕上唯一不动的东西",
          en: "The quick-switch section head settles the same way when the folder or the query changes, so the caption is no longer the only thing on screen that changes without moving",
          ja: "クイック切替の見出しも、フォルダや検索語が変わると同じように着地します。画面で唯一動かない文字、ではなくなりました",
          es: "El encabezado de cambio rápido se asienta igual al cambiar de carpeta o de búsqueda: ya no es lo único que cambia sin moverse",
          "zh-TW": "快速切換的分組標題在換目錄、開關查詢時同樣落位，標題不是螢幕上唯一不動的東西",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "底栏计数每换一次值轻跳一次：看得出搜索又跑了一遍，而不是数字悄悄变成另一个数字",
          en: "The footer count ticks every time it is replaced, so the search visibly ran again instead of a number quietly becoming another number",
          ja: "フッターの件数は値が入れ替わるたびに小さく跳ねます。数字が黙って別の数字になるのではなく、検索がもう一度走ったことが分かります",
          es: "El contador del pie da un pequeño salto cada vez que cambia: se ve que la búsqueda volvió a correr y no que un número se convirtió en otro",
          "zh-TW": "底欄計數每換一次值輕跳一次：能看出搜尋真的又跑了一遍，而不是數字悄悄變成另一個數字",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "节拍判据加第七类：值块没以值作 key、CSS 没写换值帧，门禁直接红",
          en: "The beat audit gained a seventh class: a value block that is not keyed on its value, or a CSS without the swap keyframe, now fails the gate",
          ja: "拍の監査に第 7 分類を追加。値ブロックが値を key にしていない、または CSS に入れ替えのキーフレームが無いと失敗します",
          es: "La auditoría de ritmo suma una séptima clase: un bloque de valor sin key por valor, o un CSS sin el fotograma de intercambio, falla",
          "zh-TW": "節拍判據加第七類：值塊沒以值作 key、CSS 沒寫換值幀，門禁直接紅",
        },
      },
    ],
  },
  {
    version: "1.23.0",
    date: "2026-12-25",
    title: {
      zh: "浮层关掉时也有节拍",
      en: "Layers leave on a beat too",
      ja: "層を閉じる時にも拍を",
      es: "Las capas también salen con ritmo",
      "zh-TW": "浮層關掉時也有節拍",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "七个浮层关闭走退场：遮罩淡出、面板回缩再卸载",
          en: "All seven overlays now play an exit beat: the scrim fades, the panel shrinks back, and only then is it unmounted",
          ja: "7 つのオーバーレイは閉じる時も退場します。幕が淡く消え、パネルが縮んでから外れます",
          es: "Las siete capas ahora tienen salida: el velo se desvanece y el panel se encoge antes de desmontarse",
          "zh-TW": "七個浮層關閉走退場：遮罩淡出、面板回縮再卸載",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "更新条关闭先收高度，列表逐帧上移而不是一帧跳 40 px",
          en: "Closing the update strip folds its height first, so the list moves up frame by frame instead of jumping 40 px",
          ja: "更新バーを閉じる時は高さを先に畳み、一覧は 1 フレームで 40 px 飛ばずに追従します",
          es: "Cerrar la franja de actualización pliega su altura: la lista sube fotograma a fotograma en lugar de saltar 40 px",
          "zh-TW": "更新條關閉先收高度，列表逐幀上移而不是一幀跳 40 px",
        },
      },
      {
        kind: "new",
        text: {
          zh: "关闭通道统一：Esc、点遮罩、取消与执行后收场同一条退场",
          en: "One exit path for every way of closing: Escape, a click on the dimmed plane, 取消 and the close after a command all take it",
          ja: "閉じ方は一つに統一。Esc、幕のクリック、キャンセル、実行後の終了が同じ退場を通ります",
          es: "Una sola salida para todos los cierres: Escape, el clic en el velo, Cancelar y el cierre tras un comando",
          "zh-TW": "關閉通道統一：Esc、點遮罩、取消與執行後收場同一條退場",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "节拍判据加第六类：浮层与挤压内容的条缺退场通道直接红",
          en: "The beat audit gained a sixth class: an overlay or a pushing bar without an exit channel now fails the gate",
          ja: "拍の監査に第 6 分類を追加。オーバーレイや押し出すバーに退場経路が無いと失敗します",
          es: "La auditoría de ritmo suma una sexta clase: una capa o franja que empuja sin canal de salida falla",
          "zh-TW": "節拍判據加第六類：浮層與擠壓內容的條缺退場通道直接紅",
        },
      },
    ],
  },
  {
    version: "1.22.0",
    date: "2026-12-25",
    title: {
      zh: "列表行的进出都有节拍",
      en: "Rows come and go on a beat",
      ja: "行の出入りにも拍を",
      es: "Las filas entran y salen con ritmo",
      "zh-TW": "列表列的進出都有節拍",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "四个列表删行先塌陷再落地：57 px 行分 4 帧收，下一行逐帧跟随",
          en: "Deleting a row in any of the four settings lists now collapses its height first: a 57 px row closes over 4 frames, and the row below no longer jumps 63 px in a single frame",
          ja: "設定画面の 4 つの一覧は、削除時にまず高さを畳みます。57 px の行は 4 フレームで閉じ、下の行が同じフレームで 63 px 飛ぶことはなくなりました",
          es: "Borrar una fila en las cuatro listas de ajustes ahora pliega primero su altura: una fila de 57 px se cierra en 4 fotogramas y la de abajo ya no salta 63 px en un solo fotograma",
          "zh-TW": "四個列表刪列先塌陷再落地：57 px 列分 4 幀收，下一列逐幀跟隨",
        },
      },
      {
        kind: "new",
        text: {
          zh: "新增与撤销回填的行带 3 px 浅浮入场",
          en: "A row that was just added rises 3 px into place, and a row restored by undo takes the same beat",
          ja: "追加された行は 3 px 浮き上がって入り、取り消しで戻った行も同じ拍で入ります",
          es: "Una fila recién añadida sube 3 px hasta su sitio, y la que vuelve con deshacer lleva el mismo ritmo",
          "zh-TW": "新增與復原回填的列帶 3 px 淺浮入場",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "撤销条落回时「设置实时保存」同拍归位",
          en: "When the undo strip hands back, 「设置实时保存」 returns on the same beat instead of snapping in",
          ja: "取り消しバーが戻るとき「設定はリアルタイム保存」も同じ拍で戻り、硬い切り替えがなくなりました",
          es: "Cuando la barra de deshacer se retira, «los ajustes se guardan al instante» vuelve con el mismo ritmo en lugar de aparecer de golpe",
          "zh-TW": "復原條落回時「設定即時儲存」同拍歸位",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "节拍判据补上注释盲点，此前底部撤销条整块绕过检查",
          en: "The beat audit now sees blocks mounted after a comment line; the footer undo strip used to slip past the check entirely",
          ja: "拍の検査が「条件の後にコメントを挟んで表示する」塊も見るようになりました。従来は下部の取り消しバーが検査を丸ごとすり抜けていました",
          es: "La auditoría de ritmo ya ve los bloques montados tras una línea de comentario; la barra de deshacer del pie se saltaba la comprobación por completo",
          "zh-TW": "節拍判據補上註解盲點，先前底部復原條整塊繞過檢查",
        },
      },
    ],
  },
  {
    version: "1.21.0",
    date: "2026-12-25",
    title: {
      zh: "折叠先给高度，挂载都有归属",
      en: "Height first when a panel folds, and every mount has its reason",
      ja: "折りたたみは高さから、出現にはすべて帰属を",
      es: "Primero la altura al plegar, y cada aparición con su criterio",
      "zh-TW": "折疊先給高度，掛載都有歸屬",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "设置页折叠按高度开合：展开 167 ms 分 12 帧走完，箭头与高度同拍",
          en: "Folding sections in settings now grow by height: 12 frames over 167 ms, with the arrow turning in step",
          ja: "設定画面の折りたたみは高さで開きます。167 ミリ秒で 12 フレーム、矢印も同じ拍で回ります",
          es: "Las secciones plegables de ajustes crecen por altura: 12 fotogramas en 167 ms, con la flecha girando al mismo ritmo",
          "zh-TW": "設定頁折疊按高度開合：展開 167 ms 分 12 幀走完，箭頭與高度同拍",
        },
      },
      {
        kind: "new",
        text: {
          zh: "空态与无结果从下方浮起 3 px，只动位移不叠透明度",
          en: "Empty and no-result states rise 3 px from below, moving without a second fade",
          ja: "空の状態と該当なしは下から 3 ピクセル浮き上がり、透明度は重ねません",
          es: "Los estados vacíos y sin resultados suben 3 px desde abajo, sin apilar otra transparencia",
          "zh-TW": "空態與無結果從下方浮起 3 px，只動位移不疊透明度",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "五处折叠共用一个容器：高度、裁剪、键盘焦点一起管",
          en: "Five folding blocks now share one container that owns height, clipping and keyboard focus",
          ja: "五か所の折りたたみが一つの容器を共有し、高さ・切り取り・キーボードフォーカスをまとめて扱います",
          es: "Cinco bloques plegables comparten un contenedor que gobierna altura, recorte y foco de teclado",
          "zh-TW": "五處折疊共用一個容器：高度、裁剪、鍵盤焦點一起管",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "节拍审计加第五类：条件渲染的块必须有归属，瞬时须写理由",
          en: "The beat audit gained a fifth rule: a conditionally rendered block needs an owner, and an instant one needs a reason",
          ja: "テンポ監査に第五の規則を追加しました。条件付きで描画される塊には帰属が必要で、即時なら理由を書きます",
          es: "La auditoría de ritmo suma una quinta regla: todo bloque condicional necesita criterio, y ser instantáneo exige un motivo",
          "zh-TW": "節拍審計加第五類：條件渲染的區塊必須有歸屬，瞬時須寫理由",
        },
      },
    ],
  },
  {
    version: "1.20.0",
    date: "2026-12-25",
    title: {
      zh: "一次只淡一层，跨屏才算远",
      en: "One fade per arrival, and a real walk for a long jump",
      ja: "フェードは一層だけ、長い移動はちゃんと歩く",
      es: "Un solo desvanecido por llegada, y un recorrido de verdad para los saltos largos",
      "zh-TW": "一次只淡一層，跨屏才算遠",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "首屏只淡一层：行不再叠在卡片淡入里（同帧实测 0.15 → 0.73）",
          en: "The first screen fades in once: the card already ramps, so the rows no longer fade inside it (measured in the same frame: 0.15 → 0.73)",
          ja: "最初の画面は一度だけフェードインします。カードが既に淡く入るので、行がその中でもう一度薄くなることはありません（同一フレームの実測 0.15 → 0.73）",
          es: "La primera pantalla aparece una sola vez: la tarjeta ya hace el fundido, así que las filas no se desvanecen dentro de ella (medido en el mismo fotograma: 0,15 → 0,73)",
          "zh-TW": "首屏只淡一層：列不再疊在卡片淡入裡（同幀實測 0.15 → 0.73）",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "滚动按距离分两拍：跨一屏改 280 ms，一步一行仍 120 ms",
          en: "Scrolling has two beats by distance: one row still takes 120 ms, while a jump beyond a screen (Home / End, a row far down the list) takes 280 ms instead of crossing two thousand pixels in a strobe",
          ja: "スクロールは距離で二段のテンポになりました。一行なら従来どおり 120 ミリ秒、一画面を超える移動（Home / End、遠い行への移動）は 280 ミリ秒で、二千ピクセルを一瞬で飛び越えません",
          es: "El desplazamiento tiene dos tiempos según la distancia: una fila sigue tardando 120 ms, pero un salto de más de una pantalla (Home / End, una fila muy lejana) tarda 280 ms en lugar de cruzar dos mil píxeles de golpe",
          "zh-TW": "捲動按距離分兩拍：跨一屏改 280 ms，一步一列仍 120 ms",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "设置页连切不再误记：回位途中不会被当成停下的位置",
          en: "Paging quickly in settings no longer lets the previous page's timer end the walk early, so a mid-restore position is no longer remembered as the resting place",
          ja: "設定画面で素早く切り替えても、前のページのタイマーが移動中の判定を早く終わらせなくなり、移動の途中が「止めた位置」として記憶されません",
          es: "Cambiar de página rápido en los ajustes ya no deja que el temporizador de la página anterior termine el recorrido antes de tiempo, así que una posición a medio restaurar ya no se guarda como el lugar de reposo",
          "zh-TW": "設定頁連切不再誤記：回位途中不會被當成停下的位置",
        },
      },
      {
        kind: "new",
        text: {
          zh: "节拍审计进门禁：死令牌、单节拍、只淡不位移都当场红",
          en: "A beat audit now gates the build: a token nobody uses, one beat shared by every scroll, or a layer that only fades in without moving all turn it red",
          ja: "テンポの監査がゲートに入りました。使われていないトークン、すべてのスクロールが同じテンポ、動きのないフェードだけの入場はその場で赤くなります",
          es: "Una auditoría de tiempos ahora forma parte de la verificación: un token que nadie usa, un solo tiempo para todo el desplazamiento o una capa que solo aparece sin desplazarse la marcan en rojo",
          "zh-TW": "節拍審計進門禁：死權杖、單節拍、只淡不移位都當場紅",
        },
      },
    ],
  },
  {
    version: "1.19.0",
    date: "2026-12-25",
    title: {
      zh: "开机后更快搜到东西",
      en: "Searchable sooner after a cold start",
      ja: "起動直後から、より早く検索できる",
      es: "Se puede buscar antes tras un arranque en frío",
      "zh-TW": "開機後更快搜到東西",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "索引改成分段并行解压：开机读取从 1.2 s 压到 0.6 s 以内",
          en: "The index is now split into segments decoded in parallel: the start-up read drops from 1.2 s to under 0.6 s",
          ja: "索引を分割して並列に展開するようになり、起動時の読み込みが 1.2 秒から 0.6 秒未満に短縮",
          es: "El índice ahora se divide en segmentos que se descomprimen en paralelo: la lectura de arranque baja de 1,2 s a menos de 0,6 s",
          "zh-TW": "索引改成分段平行解壓：開機讀取從 1.2 s 壓到 0.6 s 以內",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "索引读完之前先把路径表建好，第一次搜索不再多付 70 ms",
          en: "The path table is built before the index is announced ready, so the first search no longer pays an extra 70 ms",
          ja: "索引の読み込み完了前にパス表を作るようにし、最初の検索で余分な 70 ミリ秒を払わなくなりました",
          es: "La tabla de rutas se arma antes de dar el índice por listo, así que la primera búsqueda ya no paga 70 ms extra",
          "zh-TW": "索引讀完之前先把路徑表建好，第一次搜尋不再多付 70 ms",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "旧版索引文件直接可读，不再为新格式重建整盘索引",
          en: "An index written by an older build is read as is, instead of rebuilding the whole disk for the new layout",
          ja: "旧版の索引ファイルはそのまま読め、新しい形式のためにディスク全体を作り直さなくなりました",
          es: "Un índice escrito por una versión anterior se lee tal cual, sin reconstruir todo el disco por el nuevo formato",
          "zh-TW": "舊版索引檔直接可讀，不再為新格式重建整盤索引",
        },
      },
      {
        kind: "new",
        text: {
          zh: "性能读数进基线门禁：比基线慢了门禁就红，不靠事后回想",
          en: "Performance readings now gate the build: slower than the recorded baseline turns the check red instead of being noticed later",
          ja: "性能の実測値がゲートの対象になり、記録した基準より遅いとその場で赤くなります",
          es: "Las mediciones de rendimiento ahora forman parte de la verificación: ir más lento que la referencia registrada la marca en rojo en el momento",
          "zh-TW": "效能讀數進基線門禁：比基線慢了門禁就紅，不靠事後回想",
        },
      },
    ],
  },
  {
    version: "1.18.0",
    date: "2026-12-25",
    title: {
      zh: "打到一半的字，不等上一遍扫完",
      en: "A keystroke no longer waits for the scan it replaced",
      ja: "打ちかけの一文字が、置き換えたスキャンを待たない",
      es: "Una pulsación ya no espera al escaneo que reemplazó",
      "zh-TW": "打到一半的字，不等上一遍掃完",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "连续打字时，被下一次按键取代的那次搜索会自己停下，不再和当前这次抢同一个线程池",
          en: "While typing continues, a search replaced by the next keystroke stops on its own instead of competing with the current one for the same pool",
          ja: "続けて入力すると、次のキーで置き換えられた検索は自分から止まり、今の検索と同じスレッドプールを取り合いません",
          es: "Al seguir escribiendo, la búsqueda que reemplaza la siguiente pulsación se detiene sola en lugar de competir con la actual por el mismo grupo de hilos",
          "zh-TW": "連續打字時，被下一次按鍵取代的那次搜尋會自己停下，不再和當前這次搶同一個執行緒池",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "启动时不再预先读取剪贴板历史：首屏看不到它，一次多余的往返和重绘都省掉",
          en: "Startup no longer pre-loads the clipboard history: the first screen never shows it, so the extra round trip and re-render are gone",
          ja: "起動時にクリップボード履歴を先読みしなくなりました。最初の画面には出ないので、余分な往復と再描画を省きます",
          es: "El arranque ya no precarga el historial del portapapeles: la primera pantalla no lo muestra, así que se ahorra el viaje y el repintado",
          "zh-TW": "啟動時不再預先讀取剪貼簿歷史：首屏看不到它，一次多餘的往返與重繪都省掉",
        },
      },
      {
        kind: "new",
        text: {
          zh: "新增性能冒烟：一条命令量出可输入、键入到出结果、后端搜索与滚动帧",
          en: "New performance smoke run: one command measures time-to-input, keystroke-to-result, backend search and scroll frames — a new build is all it takes",
          ja: "性能スモークを追加：「入力可能まで／キーから結果まで／バックエンド検索／スクロールのフレーム」を 1 コマンドで計測",
          es: "Nueva prueba de humo de rendimiento: un comando mide tiempo hasta poder escribir, tecla hasta resultado, búsqueda del backend y fotogramas de desplazamiento",
          "zh-TW": "新增效能冒煙：一條指令量出「可輸入 / 鍵入到出結果 / 後端搜尋 / 滾動影格」，換版本只換 exe",
        },
      },
    ],
  },
  {
    version: "1.17.0",
    date: "2026-12-25",
    title: {
      zh: "该一起动的，一个都不许掉队",
      en: "Nothing that should move gets left behind",
      ja: "一緒に動くべきものが、ひとつも取り残されない",
      es: "Nada de lo que debe moverse se queda atrás",
      "zh-TW": "該一起動的，一個都不許掉隊",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "外观页选中一张皮肤卡时，选中环跟着边框一起淡进来，不再一帧套上",
          en: "Selecting a skin card on the Appearance page fades its selection ring in with the border instead of snapping it on",
          ja: "外観ページでスキンカードを選ぶと、選択リングが枠線と一緒にフェードインし、一瞬で付かなくなりました",
          es: "Al elegir una tarjeta de aspecto, su anillo de selección aparece desvaneciéndose junto con el borde, no de golpe",
          "zh-TW": "外觀頁選中一張外觀卡時，選取環跟著邊框一起淡進來，不再一幀套上",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "快捷键预设被禁用时，文字与底色一起暗下去，透明度不再单独硬切",
          en: "A disabled shortcut preset now dims its label and fill together, instead of snapping its opacity on its own",
          ja: "ショートカットのプリセットが無効なとき、文字と背景が一緒に暗くなり、不透明度だけが硬く切り替わりません",
          es: "Un ajuste predefinido desactivado atenúa su texto y su fondo a la vez, sin que la opacidad salte por su cuenta",
          "zh-TW": "快速鍵預設被停用時，文字與底色一起暗下去，透明度不再單獨硬切",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "新增一条门禁：任何状态的过渡没覆盖到会变的属性都会红，不只是「有没有写过渡」",
          en: "A new gate fails when a state's transition misses a property it changes, not merely when the transition is absent",
          ja: "新しいゲートを追加：状態のトランジションが変化するプロパティを外していると赤になり、「書いてあるか」だけでは通しません",
          es: "Nueva compuerta: falla si la transición de un estado omite una propiedad que cambia, no solo si falta la transición",
          "zh-TW": "新增一條門禁：任何狀態的過渡沒覆蓋到會變的屬性都會紅，不只是「有沒有寫過渡」",
        },
      },
    ],
  },
  {
    version: "1.16.0",
    date: "2026-12-25",
    title: {
      zh: "过渡只管该动的那几样",
      en: "Transitions cover only what should move",
      ja: "トランジションは動くべきものだけに",
      es: "Las transiciones cubren solo lo que debe moverse",
      "zh-TW": "過渡只管該動的那幾樣",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "快速切换里「只是猜测」的目录行不再一帧变暗，而是跟底色一起淡下去",
          en: "In Quick Switch, a folder row that is only a guess no longer dims in one frame — it fades with the tint",
          ja: "クイック切り替えで「推測」のフォルダ行が一瞬で暗くならず、背景色と一緒にフェードします",
          es: "En el cambio rápido, una carpeta que solo es una conjetura ya no se atenúa en un fotograma: se desvanece junto con el fondo",
          "zh-TW": "快速切換裡「只是猜測」的目錄列不再一幀變暗，而是跟底色一起淡下去",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "标签与热键按钮的过渡只点名会变的属性，改文案时按钮宽度不再跟着滑",
          en: "Tag and hotkey buttons now name the properties that change, so swapping their label no longer slides their width",
          ja: "タグとホットキーのボタンは変化するプロパティだけを指定し、ラベルを差し替えても幅が滑らなくなりました",
          es: "Los botones de etiqueta y de atajo nombran solo las propiedades que cambian, así que cambiar su texto ya no desliza su ancho",
          "zh-TW": "標籤和熱鍵按鈕的過渡只點名會變的屬性，改文案時按鈕寬度不再跟著滑",
        },
      },
    ],
  },
  {
    version: "1.15.0",
    date: "2026-12-25",
    title: {
      zh: "该跟着一起动的，不再一帧跳到位",
      en: "The parts that should move along no longer snap into place",
      ja: "一緒に動くべき部分が、一瞬で切り替わらなくなりました",
      es: "Las piezas que debían acompañar el movimiento ya no saltan en un fotograma",
      "zh-TW": "該跟著一起動的，不再一幀跳到位",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "设置页左栏的图标跟行底色同拍变强调色，不再比文字先到",
          en: "Settings rail icons now reach the accent colour on the same beat as the row label",
          ja: "設定の左列アイコンは、行の文字と同じテンポでアクセント色になります",
          es: "Los iconos de la columna de ajustes llegan al color de acento al mismo tiempo que la etiqueta",
          "zh-TW": "設定頁左欄的圖示跟行底色同拍變成強調色，不再比文字先到",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "重命名框和便签输入框的焦点边框淡入，与设置页搜索框同拍",
          en: "The rename and notes fields now fade their focus edge in, matching the settings search box",
          ja: "名前変更欄とメモ欄のフォーカス枠が、設定の検索欄と同じテンポでフェードインします",
          es: "Los campos de renombrar y de notas ahora atenúan su borde de foco, igual que el buscador de ajustes",
          "zh-TW": "重新命名框和便箋輸入框的焦點邊框淡入，與設定頁搜尋框同拍",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "总开关关掉时，滑块与它的数值一起变灰，而不是一帧掉色",
          en: "When a master switch goes off, its slider and value dim together instead of dropping colour in one frame",
          ja: "大元のスイッチを切ると、スライダーと数値が一緒に沈み、一瞬で色が抜けなくなりました",
          es: "Al apagar un interruptor principal, su control y su valor se atenúan juntos en lugar de perder color de golpe",
          "zh-TW": "總開關關掉時，滑桿與它的數值一起變灰，而不是一幀掉色",
        },
      },
    ],
  },
  {
    version: "1.14.0",
    date: "2026-12-25",
    title: {
      zh: "提示条按自己的节奏走完，设置页左栏的当前页会走过去",
      en: "Toasts finish their own exit, and the settings rail now shows where the current page sits",
      ja: "通知は自分のテンポで退場し、設定の左列は現在のページの位置を示します",
      es: "Los avisos terminan su propia salida, y la columna de ajustes muestra dónde está la página actual",
      "zh-TW": "提示條按自己的節奏走完，設定頁左欄的當前頁會走過去",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "提示条的退场改用缓入缓出，不再一闪就没",
          en: "Toast dismissal now eases in and out instead of vanishing in a single frame",
          ja: "通知の退場はイーズインアウトになり、一瞬で消えなくなりました",
          es: "La salida de los avisos ahora acelera y frena en lugar de desaparecer en un fotograma",
          "zh-TW": "提示條的退場改用緩入緩出，不再一閃就沒",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "连续两条提示，第二条也会重新淡入",
          en: "A second notice in a row now fades in again instead of swapping text in place",
          ja: "続けて出る二件目の通知も、その場で文字が変わるのではなく再びフェードインします",
          es: "Un segundo aviso seguido vuelve a aparecer con fundido en lugar de cambiar el texto en el sitio",
          "zh-TW": "連續兩條提示，第二條也會重新淡入",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "设置页左栏多了一条会走动的当前页竖条，切页时滑过去",
          en: "The settings rail marks the current page with a bar that travels when the page changes",
          ja: "設定の左列に、ページを切り替えると移動する現在位置のバーが付きました",
          es: "La columna de ajustes marca la página actual con una barra que se desplaza al cambiar de página",
          "zh-TW": "設定頁左欄多了一條會走動的當前頁豎條，切頁時滑過去",
        },
      },
    ],
  },
  {
    version: "1.13.0",
    date: "2026-12-25",
    title: {
      zh: "分组标题该被推走时就被推走，结果列表不再多一条线",
      en: "Section heads now ride out with their last rows, and the results list drops a line it never needed",
      ja: "見出しは最後の行と一緒に押し出され、結果リストからは不要な線が消えました",
      es: "Los títulos de sección salen empujados con sus últimas filas, y la lista de resultados pierde una línea que no hacía falta",
      "zh-TW": "分組標題該被推走時就被推走，結果列表不再多一條線",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "每个分区成为独立区块，切到下一组时旧标题被行推上去，不再原地换字",
          en: "Each section is now its own box, so the outgoing head is pushed up by its last rows instead of being swapped in place",
          ja: "各セクションが独立したボックスになり、次の組へ移るとき古い見出しは行に押し上げられ、その場で文字が入れ替わらなくなりました",
          es: "Cada sección es ahora su propia caja, así que el título saliente es empujado hacia arriba por sus últimas filas en lugar de cambiar en el sitio",
          "zh-TW": "每個分區成為獨立區塊，切到下一組時舊標題被行推上去，不再原地換字",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "结果列表没有字母带，滚动时不再画出一条多余的分界线",
          en: "The results list carries no letter band, so scrolling it no longer draws a divider that separates nothing",
          ja: "結果リストには見出し帯がないため、スクロールしても意味のない区切り線が現れなくなりました",
          es: "La lista de resultados no lleva banda de letras, así que al desplazarla ya no aparece un separador que no separa nada",
          "zh-TW": "結果列表沒有字母帶，捲動時不再畫出一條多餘的分界線",
        },
      },
    ],
  },
  {
    version: "1.12.0",
    date: "2026-12-25",
    title: {
      zh: "行会安静地退出，吸顶边界有了边，切页回位不再瞬跳",
      en: "Rows leave quietly, the sticky edge has an edge, and returning to a page no longer teleports",
      ja: "行は静かに退出し、固定見出しの境目に線が付き、ページに戻るときの復帰が飛ばなくなりました",
      es: "Las filas se retiran en silencio, el borde fijo tiene borde, y volver a una página ya no teletransporta",
      "zh-TW": "行會安靜地退出，固定邊界有了邊，切頁回位不再瞬跳",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "删除剪贴板条目或关闭窗口时，该行 70ms 收拢淡出，下面的行不再整体跳一格",
          en: "Deleting a clipboard entry or closing a window now collapses and fades that row in 70 ms instead of shifting every row below it in one frame",
          ja: "クリップボード項目の削除やウィンドウのクローズで、その行が 70ms で縮んで消え、下の行が一気に詰まらなくなりました",
          es: "Borrar una entrada del portapapeles o cerrar una ventana ahora colapsa y desvanece esa fila en 70 ms, en vez de mover todas las de abajo de golpe",
          "zh-TW": "刪除剪貼簿條目或關閉視窗時，該行 70ms 收攏淡出，下面的行不再整體跳一格",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "列表滚起来后，吸顶字母带下沿出现一条 1px 分界，滚回顶部时淡出",
          en: "Once the list scrolls, a 1 px hairline marks the bottom of the stuck letter band and fades away back at the top",
          ja: "リストをスクロールすると、固定見出しの下端に 1px の線が現れ、先頭に戻ると消えます",
          es: "Al desplazar la lista, una línea de 1 px marca el borde inferior de la banda fija y desaparece al volver arriba",
          "zh-TW": "列表捲起來後，固定字母帶下緣出現一條 1px 分界，捲回頂部時淡出",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "设置页切回某页时，滚动位置按同一节拍走回去，不再一帧瞬跳",
          en: "Returning to a settings page now walks back to the same scroll offset on one beat instead of jumping there in a frame",
          ja: "設定ページに戻るとき、スクロール位置が同じテンポで戻るようになり、一瞬で飛ばなくなりました",
          es: "Volver a una página de ajustes ahora recorre la misma posición de desplazamiento con un solo pulso, sin saltar de golpe",
          "zh-TW": "設定頁切回某頁時，捲動位置按同一節拍走回去，不再一幀瞬跳",
        },
      },
    ],
  },
  {
    version: "1.11.0",
    date: "2026-12-25",
    title: {
      zh: "切换面板有方向，键盘滚动跟上线，失败不再混在确认里",
      en: "Panels swap in a direction, the list scrolls on the highlight's beat, failures stop looking like confirmations",
      ja: "パネルの切り替えに方向が付き、キーボードのスクロールが強調と同期し、失敗が確認と同じ見た目でなくなりました",
      es: "Los paneles cambian con dirección, la lista se desplaza al ritmo del resaltado y los fallos dejan de parecer confirmaciones",
      "zh-TW": "切換面板有方向，鍵盤捲動跟上線，失敗不再混在確認裡",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "面板切换按固定次序横移进场：往下走从右侧来，返回从左侧来；首屏不滑",
          en: "Panels now slide in along a fixed order — deeper panels arrive from the right, going back arrives from the left; the first paint does not slide",
          ja: "パネルは決まった順序で横から入ります。深いパネルは右から、戻るときは左から。初回表示は動きません",
          es: "Los paneles entran deslizándose según un orden fijo: hacia dentro desde la derecha, al volver desde la izquierda; la primera pintura no se desliza",
          "zh-TW": "面板切換按固定次序橫移進場：往下走從右側來，返回從左側來；首屏不滑",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "↑↓ 选择：列表与高亮同走 120ms 节拍，不再列表先跳到位",
          en: "↑↓ now scrolls the list on the same 120 ms beat as the highlight, instead of jumping while the tint is still fading",
          ja: "↑↓ での選択時、リストと強調が同じ 120ms で動きます。強調がまだ遷移中なのにリストだけ先に飛ぶことはありません",
          es: "↑↓ desplaza la lista en el mismo pulso de 120 ms que el resaltado, en lugar de saltar mientras el tono aún se desvanece",
          "zh-TW": "↑↓ 選擇：列表與高亮同走 120ms 節拍，不再列表先跳到",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "一次性提示分确认、提醒、失败三档，各有符号与停留时长，失败停 3.2 秒",
          en: "One-shot notices now read as confirmation, warning or failure — each with its own glyph and hold time; a failure stays 3.2 s",
          ja: "一時的な通知を確認・注意・失敗の三種に分け、それぞれ記号と表示時間を持たせました。失敗は 3.2 秒残ります",
          es: "Los avisos ahora se distinguen en confirmación, advertencia y fallo, cada uno con su símbolo y su tiempo; un fallo permanece 3,2 s",
          "zh-TW": "一次性提示分確認、提醒、失敗三檔，各有符號與停留時長，失敗停 3.2 秒",
        },
      },
    ],
  },
  {
    version: "1.10.0",
    date: "2026-12-25",
    title: {
      zh: "打字时列表不再整屏重播入场",
      en: "Typing no longer replays the entrance on the whole list",
      ja: "入力中にリスト全体が入場し直さなくなりました",
      es: "Escribir ya no reproduce la entrada de toda la lista",
      "zh-TW": "打字時列表不再整屏重播入場",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "只在换列表或首批结果时播一次入场，逐字输入不再让整屏重播 190ms 淡入",
          en: "Only a list that is reached plays the entrance; typing no longer restarts the 190 ms fade on every row",
          ja: "入場はリストを切り替えたときと最初の結果だけで、文字入力では 190ms のフェードをやり直しません",
          es: "La entrada solo se reproduce al llegar a una lista, y escribir ya no reinicia el fundido de 190 ms en cada fila",
          "zh-TW": "只在換列表或首批結果時播一次入場，逐字輸入不再讓整屏重播 190ms 淡入",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "面板、结果行、提示的入场位移改用同一套取值，四个皮肤一处可调",
          en: "Panels, rows and notices take their entrance travel from one set of values, adjustable per style",
          ja: "パネル・行・通知の入場の移動量を同じ値にまとめ、スタイルごとに調整できます",
          es: "Los paneles, las filas y los avisos toman su recorrido de entrada de un mismo conjunto de valores por estilo",
          "zh-TW": "面板、結果列、提示的入場位移改用同一套取值，四個樣式一處可調",
        },
      },
    ],
  },
  {
    version: "1.9.0",
    date: "2026-12-25",
    title: {
      zh: "面板与设置页走同一个节拍，小控件热区过 24px",
      en: "Panels and settings pages now share one beat, and small controls clear 24 px",
      ja: "パネルと設定ページが同じテンポになり、小さいコントロールの当たり判定が 24px を超えました",
      es: "Los paneles y las páginas de ajustes comparten un mismo pulso, y los controles pequeños superan los 24 px",
      "zh-TW": "面板與設定頁走同一個節拍，小控制項熱區過 24px",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "面板与设置页共用 190ms 进场节拍，行内错峰不超过 48ms",
          en: "Panel and settings pages arrive on the same 190 ms beat, with rows at most 48 ms behind",
          ja: "パネルと設定ページの到着を 190ms に統一し、行のずれは最大 48ms です",
          es: "Los paneles y las páginas de ajustes llegan en un mismo pulso de 190 ms, con las filas desfasadas como mucho 48 ms",
          "zh-TW": "面板與設定頁共用 190ms 進場節拍，行內錯峰不超過 48ms",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "小号按钮与分段控件高 24px，四个皮肤都过最小点击目标",
          en: "Small buttons and segmented controls are 24 px tall, so all four styles meet the minimum target",
          ja: "小さいボタンとセグメントを 24px にし、4 つのスタイルが最小ターゲットを満たします",
          es: "Los botones pequeños y los controles segmentados miden 24 px, así los cuatro estilos cumplen el objetivo mínimo",
          "zh-TW": "小號按鈕與分段控制項高 24px，四個面板都過最小點擊目標",
        },
      },
    ],
  },
  {
    version: "1.8.0",
    date: "2026-12-25",
    title: {
      zh: "状态页的问题能点走了，构建树不再进索引",
      en: "Problems on the status page are now clickable exits, and build trees stay out of the index",
      ja: "状態ページの問題はその場から移動でき、ビルドツリーは索引に入りません",
      es: "Los problemas de la página de estado ya llevan a su ajuste, y los árboles de compilación quedan fuera del índice",
      "zh-TW": "狀態頁的問題能點走了，建置樹不再進索引",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "运行状态页的红项带出口：一点就到对应的设置页",
          en: "A red row on the runtime status page now carries an exit: one click lands on the setting that fixes it",
          ja: "実行状態ページの赤い行に出口が付きました。一度のクリックで該当する設定へ移動します",
          es: "Una fila en rojo de la página de estado ya tiene salida: un clic lleva al ajuste que la resuelve",
          "zh-TW": "執行狀態頁的紅項帶出口：一點就到對應的設定頁",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "排除表补上 cargo-target、.pnpm-store 等构建目录",
          en: "The exclusion list now covers cargo-target, .pnpm-store and the other build trees",
          ja: "除外リストに cargo-target、.pnpm-store などのビルド用ディレクトリを追加",
          es: "La lista de exclusiones cubre ahora cargo-target, .pnpm-store y otros árboles de compilación",
          "zh-TW": "排除表補上 cargo-target、.pnpm-store 等建置目錄",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "唤起时在后台重新触一遍索引页，长时间闲置后首查不再等换页",
          en: "Every summon re-touches the index pages in the background, so a first query after a long idle no longer waits for the swap-in",
          ja: "呼び出すたびに索引ページを背後で触り直すため、長時間の放置後の初回検索がページ入替を待ちません",
          es: "Cada invocación vuelve a tocar las páginas del índice en segundo plano, así la primera búsqueda tras un rato inactivo no espera al intercambio de páginas",
          "zh-TW": "喚起時在背景重新觸一遍索引頁，長時間閒置後首查不再等換頁",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "门禁在 Rust 没改时跳过 cargo 两项，一次省下好几分钟",
          en: "The gate skips its two cargo steps when nothing under src-tauri changed, saving minutes per run",
          ja: "src-tauri に変更がなければゲートは cargo の二項目を飛ばし、実行ごとに数分を節約します",
          es: "La compuerta omite sus dos pasos de cargo si nada cambió en src-tauri, y ahorra minutos por ejecución",
          "zh-TW": "門禁在 Rust 沒改時跳過 cargo 兩項，一次省下好幾分鐘",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "发版脚本先查更新日志再打包，不再为补日志重打一次",
          en: "The release script checks the changelog before it builds, so a missing note no longer costs a second build",
          ja: "リリーススクリプトは更新履歴を先に確認してからビルドするため、書き忘れで二度ビルドすることがなくなりました",
          es: "El script de publicación comprueba el registro de cambios antes de compilar, así una nota olvidada ya no cuesta una segunda compilación",
          "zh-TW": "發版腳本先查更新日誌再打包，不再為補日誌重打一次",
        },
      },
    ],
  },
  {
    version: "1.7.39",
    date: "2026-12-25",
    title: {
      zh: "安装包不再漏传，发版收成两条命令",
      en: "Installers no longer go missing from a release, and shipping is two commands",
      ja: "インストーラーがリリースから抜けなくなり、公開作業は二つのコマンドに",
      es: "Los instaladores ya no faltan en la versión, y publicar son dos comandos",
      "zh-TW": "安裝包不再漏傳，發版收成兩條命令",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "1.7.38 的更新漏了安装包：更新器拿到空列表。已补传，门禁也会拦",
          en: "1.7.38 shipped without its installers, so the updater saw an empty asset list; they are restored, and the gate now goes red when they are missing",
          ja: "1.7.38 にはインストーラーが添付されておらず、更新プログラムは空のアセット一覧を受け取りました。補填し、欠けていればゲートが赤くなります",
          es: "La 1.7.38 se publicó sin instaladores y el actualizador recibió una lista vacía; ya están repuestos y la compuerta se pone en rojo si faltan",
          "zh-TW": "1.7.38 的更新漏了安裝包：更新器拿到空清單。已補傳，門禁也會攔",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "发版开销砍半：一条 gate 跑完 16 项，一条脚本出全部产物",
          en: "The fixed cost of a release is halved: one npm run gate runs all 16 checks, one release.ps1 produces the version bump, installers and portable zip",
          ja: "リリースの固定作業を半分に：npm run gate が 16 項目をまとめて実行し、release.ps1 が版番号・インストーラー・ポータブル版を作ります",
          es: "El coste fijo de una versión se reduce a la mitad: npm run gate ejecuta las 16 comprobaciones y release.ps1 genera la versión, los instaladores y el zip portátil",
          "zh-TW": "發版開銷砍半：一條 gate 跑完 16 項，一條腳本出全部產物",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "任意两版可并排测速：同索引同查询，出 A/B 与差值",
          en: "Any two builds can be timed side by side: same index, same queries, an A/B table with the difference",
          ja: "任意の二つの版を並べて計測できます。同じ索引・同じクエリで A/B と差分を出力",
          es: "Dos compilaciones cualesquiera se pueden medir en paralelo: mismo índice, mismas consultas, tabla A/B con la diferencia",
          "zh-TW": "任意兩版可並排測速：同索引同查詢，出 A/B 與差值",
        },
      },

    ],
  },
  {
    version: "1.7.38",
    date: "2026-12-25",
    title: {
      zh: "载入索引的两秒有提示了，首查慢也能定位",
      en: "The two index-loading seconds are now labelled, and a slow first query can be located",
      ja: "索引読み込み中の二秒に表示が出て、初回検索が遅い原因も特定できます",
      es: "Los dos segundos de carga del índice ya se muestran, y una primera búsqueda lenta se puede ubicar",
      "zh-TW": "載入索引的兩秒有提示了，首查慢也能定位",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "索引还在读盘时底栏报「正在载入索引…」，不再报 0 个文件",
          en: "While the index is still being read the footer says “Loading the index…”, not 0 files",
          ja: "索引を読み込み中はフッターが「インデックスを読み込み中…」と表示し、0 ファイルとは出しません",
          es: "Mientras se lee el índice el pie dice «Cargando el índice…» y no 0 archivos",
          "zh-TW": "索引還在讀取時底欄報「正在載入索引…」，不再報 0 個檔案",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "第一次查询把设置、目录表、线程池、扫描四段写进诊断日志",
          en: "The first query logs its settings, directory table, thread pool and scan time separately",
          ja: "初回検索は設定・ディレクトリ表・スレッドプール・走査の四段階をログに残します",
          es: "La primera búsqueda registra por separado ajustes, tabla de carpetas, hilos y recorrido",
          "zh-TW": "第一次查詢把設定、目錄表、執行緒池、掃描四段寫進診斷日誌",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "线程档基准入测：1 / 2 / 4 / 全核四档，确认扫描随核数扩展",
          en: "A thread-count benchmark joins the suite: 1 / 2 / 4 / all cores, confirming the scan scales",
          ja: "スレッド数ベンチを追加：1 / 2 / 4 / 全コアの四段階で走査の拡張を確認",
          es: "Se añade una prueba por número de hilos: 1 / 2 / 4 / todos los núcleos, para confirmar el escalado",
          "zh-TW": "執行緒檔基準入測：1 / 2 / 4 / 全核四檔，確認掃描隨核數擴展",
        },
      },
    ],
  },
  {
    version: "1.7.37",
    date: "2026-12-25",
    title: {
      zh: "路径扫描改问目录表，不再逐条翻 80MB 路径",
      en: "Path matching asks a directory table instead of re-reading 80 MB of paths",
      ja: "パス照合はディレクトリ表に問い合わせ、80MB のパスを走査しなくなりました",
      es: "La búsqueda en rutas consulta una tabla de carpetas en vez de releer 80 MB",
      "zh-TW": "路徑掃描改問目錄表，不再逐條翻 80MB 路徑",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "普通查询 13–28ms → 5–7ms：路径步先查目录表，跳过不可能命中的条目",
          en: "Ordinary queries go from 13–28 ms to 5–7 ms: the path step consults a directory table first and skips what cannot match",
          ja: "通常の検索が 13〜28ms から 5〜7ms に。パス照合は先にディレクトリ表を引き、一致し得ない項目を飛ばします",
          es: "Las consultas pasan de 13–28 ms a 5–7 ms: la ruta consulta antes una tabla de carpetas y se salta lo que no puede coincidir",
          "zh-TW": "一般查詢 13–28ms → 5–7ms：路徑步先查目錄表，跳過不可能命中的項目",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "目录表约 8MB：46,828 个目录去重，开机后台一次备好",
          en: "The table costs about 8 MB: 46,828 directories deduplicated, prepared once in the background at start-up",
          ja: "表は約 8MB。46,828 個のディレクトリを重複排除し、起動時にバックグラウンドで一度だけ用意します",
          es: "La tabla ocupa unos 8 MB: 46.828 carpetas sin duplicados, preparada una vez en segundo plano al arrancar",
          "zh-TW": "目錄表約 8MB：46,828 個目錄去重，開機後台一次備好",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "先名字后路径的判定不变：命中总数与结果逐条一致",
          en: "Name-then-path order is unchanged: hit counts and results are identical entry by entry",
          ja: "名前→パスの判定順は変わりません。総ヒット数も結果も項目単位で一致します",
          es: "El orden nombre→ruta no cambia: los recuentos y los resultados coinciden uno a uno",
          "zh-TW": "先名字後路徑的判定不變：命中總數與結果逐條一致",
        },
      },
    ],
  },
  {
    version: "1.7.36",
    date: "2026-12-25",
    title: {
      zh: "运行行不再每次按键去翻整条 PATH",
      en: "The run row stops walking the whole PATH on every keystroke",
      ja: "実行行がキー入力のたびに PATH 全体を走査しなくなりました",
      es: "La fila de ejecución deja de recorrer todo el PATH en cada pulsación",
      "zh-TW": "執行列不再每次按鍵去翻整條 PATH",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "普通文件查询 82–105ms → 15–30ms：运行行改读 PATH 清单",
          en: "Ordinary file queries go from 82–105 ms to 15–30 ms: the run row reads a PATH listing instead of probing each directory",
          ja: "通常のファイル検索が 82〜105ms から 15〜30ms に。実行行は PATH の一覧を使い、ディレクトリごとの拡張子試行をやめました",
          es: "Las consultas de archivos pasan de 82–105 ms a 15–30 ms: la fila de ejecución lee un listado del PATH en vez de sondear cada carpeta",
          "zh-TW": "一般檔案查詢 82–105ms → 15–30ms：執行列改用 PATH 目錄清單，不再逐目錄試副檔名",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "`App Paths` 命中留 30 秒，`notepad` 不再每次读注册表",
          en: "`App Paths` lookups are kept for 30 s, so names like `notepad` stop re-reading the registry",
          ja: "`App Paths` の結果を 30 秒保持し、`notepad` などの名前でレジストリを読み直しません",
          es: "Los resultados de `App Paths` se guardan 30 s: nombres como `notepad` dejan de leer el registro",
          "zh-TW": "`App Paths` 的命中結果保留 30 秒，`notepad` 這類常見名字不再每次讀登錄檔",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "清单在启动时后台建好，第一次按键不承担这 24ms",
          en: "The listing is built in the background at startup, so the first keystroke does not pay its 24 ms",
          ja: "一覧は起動時にバックグラウンドで作成され、最初の入力が 24ms を負担しません",
          es: "El listado se arma en segundo plano al arrancar y la primera tecla no paga sus 24 ms",
          "zh-TW": "清單在啟動時背景建好，第一次按鍵不承擔這 24ms",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "新装的程序最多 30 秒内出现在运行行，期间搜索照常",
          en: "A newly installed program shows up in the run row within 30 s; search keeps working meanwhile",
          ja: "新しく入れたプログラムは 30 秒以内に実行行へ現れます（検索は通常どおり）",
          es: "Un programa recién instalado aparece en la fila de ejecución en 30 s; la búsqueda sigue igual",
          "zh-TW": "新裝的程式最多 30 秒內出現在執行列，期間搜尋照常",
        },
      },
    ],
  },
  {
    version: "1.7.35",
    date: "2026-12-25",
    title: {
      zh: "短查询快了三成，路径只认连续片段",
      en: "Short queries are about 30% faster and a path matches contiguous text only",
      ja: "短い検索が約 3 割速くなり、パスは連続一致のみに",
      es: "Las consultas cortas van un 30% más rápido y la ruta solo coincide en texto contiguo",
      "zh-TW": "短查詢快了三成，路徑只認連續片段",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "一到三个字的查询 105–120ms → 82–88ms",
          en: "Queries of 1–3 characters go from 105–120 ms to 82–88 ms",
          ja: "1〜3 文字の検索が 105〜120ms から 82〜88ms に",
          es: "Las consultas de 1 a 3 caracteres pasan de 105–120 ms a 82–88 ms",
          "zh-TW": "一到三個字的查詢 105–120ms → 82–88ms",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "路径只认连续片段，`chr` 的命中从 27 万条回到 1.6 万条",
          en: "A path matches contiguous text only, so `chr` returns 16k hits instead of 271k",
          ja: "パスは連続一致のみになり、`chr` の命中が 27 万件から 1.6 万件に",
          es: "La ruta solo coincide en texto contiguo: `chr` pasa de 271 mil a 16 mil resultados",
          "zh-TW": "路徑只認連續片段，`chr` 的命中從 27 萬條回到 1.6 萬條",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "单个字母不再拿去匹配路径，底栏命中数不再虚高",
          en: "A lone letter no longer matches paths, so the hit count stops inflating",
          ja: "1 文字をパスに照合しなくなり、下端の命中数が水増しされなくなりました",
          es: "Una sola letra ya no coincide con rutas y el contador deja de inflarse",
          "zh-TW": "單個字母不再拿去匹配路徑，底欄命中數不再虛高",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "更长的词只在上次命中里继续筛：`chrome` 42ms → 13ms",
          en: "Longer words keep filtering the previous hits: `chrome` from 42 to 13 ms",
          ja: "長い語は前回の命中だけを絞り込み、`chrome` が 42ms から 13ms に",
          es: "Las palabras largas solo filtran los aciertos previos: `chrome` de 42 a 13 ms",
          "zh-TW": "更長的詞只在上次命中裡繼續篩：`chrome` 42ms → 13ms",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "名字与路径的子串扫描改用 SIMD，每次按键少扫一遍字节",
          en: "Substring scans over names and paths now use SIMD",
          ja: "名前とパスの部分一致走査を SIMD にし、1 回の入力で走査するバイト数を削減",
          es: "La búsqueda de subcadenas en nombres y rutas usa SIMD",
          "zh-TW": "名字與路徑的子串掃描改用 SIMD，每次按鍵少掃一遍位元組",
        },
      },
    ],
  },
  {
    version: "1.7.34",
    date: "2026-12-25",
    title: {
      zh: "重建索引时进度一直在动，打字也只在上次命中里继续筛",
      en: "Rebuild progress keeps moving, and each keystroke only re-sorts the last hits",
      ja: "再構築の進捗が止まらず、入力は前回の命中だけを絞り込みます",
      es: "La reconstrucción avanza sin congelarse y cada tecla solo filtra los resultados anteriores",
      "zh-TW": "重建索引時進度一直在動，打字也只在上次命中裡繼續篩",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "重建时的进度卡住半分钟再跳十万条的问题没了",
          en: "Rebuild no longer freezes for half a minute and then jumps by 100k",
          ja: "再構築の進捗が 30 秒止まって 10 万件跳ぶ問題を修正",
          es: "La reconstrucción ya no se congela medio minuto y salta 100 mil",
          "zh-TW": "重建時的進度卡住半分鐘再跳十萬條的問題沒了",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "重建索引单独算一种状态，不再说「结果会逐步出现」",
          en: "A rebuild is its own state instead of claiming results are still filling in",
          ja: "再構築は独立した状態になり「結果は順次表示」と言わなくなりました",
          es: "Reconstruir es un estado propio y ya no avisa de resultados incompletos",
          "zh-TW": "重建索引單獨算一種狀態，不再說「結果會逐步出現」",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "打的字越多越快：只在上一次的命中里继续筛",
          en: "Longer queries get faster: only the previous hits are searched again",
          ja: "入力が長いほど速く：前回の命中だけを再検索します",
          es: "Cuanto más escribes, más rápido: solo se revisan los aciertos previos",
          "zh-TW": "打的字越多越快：只在上一次的命中裡繼續篩",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "打字时索引还在背后增删文件，收窄也不会失效，新来的照样搜到",
          en: "Files landing in the index mid-typing no longer defeat the narrowing",
          ja: "入力中に索引へ増えたファイルでも絞り込みが無効にならず、拾えます",
          es: "Los archivos que entran al índice al escribir ya no anulan el filtro",
          "zh-TW": "打字時索引還在背後增刪檔案，收窄也不會失效，新來的照樣搜到",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "设置页搜索的行索引存下来，重开窗口第一次搜不再等半秒",
          en: "The settings row index is kept, so the first search after reopening does not wait",
          ja: "設定検索の行索引を保存し、開き直し後の初回検索で待たなくなりました",
          es: "El índice de filas de ajustes se guarda: la primera búsqueda ya no espera",
          "zh-TW": "設定頁搜尋的行索引存下來，重開視窗第一次搜不再等半秒",
        },
      },
    ],
  },
  {
    version: "1.7.33",
    date: "2026-12-25",
    title: {
      zh: "打字更跟手：搜索结果只留前几屏，不再把五十万条全部排一遍",
      en: "Typing keeps up: the search keeps the top screenful instead of sorting half a million hits",
      ja: "入力に追従します：50 万件を並べ替えず、上位だけを保持します",
      es: "Escribir va al día: la búsqueda guarda solo lo mejor en vez de ordenar medio millón",
      "zh-TW": "打字更跟手：搜尋結果只留前幾屏，不再把五十萬條全部排一遍",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "按键延迟从 150–390 毫秒降到 100–130 毫秒",
          en: "Keystroke latency: 150–390 ms down to 100–130 ms",
          ja: "1 打鍵の遅延が 150〜390ms から 100〜130ms に",
          es: "Latencia por pulsación: de 150–390 ms a 100–130 ms",
          "zh-TW": "按鍵延遲從 150–390 毫秒降到 100–130 毫秒",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "同分的两条结果不再因为一次重新查询而互换位置",
          en: "Two equally scored rows no longer swap places when the same query runs again",
          ja: "同点の 2 件が再検索で入れ替わらなくなりました",
          es: "Dos filas con la misma puntuación ya no se intercambian al repetir la consulta",
          "zh-TW": "同分的兩條結果不再因為一次重新查詢而互換位置",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "设置页搜索的索引改成读完就查，不再为十四次换页各等两帧",
          en: "The settings search index is read as it turns pages instead of waiting two frames for each",
          ja: "設定検索の索引はページを送りながら読み、各ページで 2 フレーム待ちません",
          es: "El índice de ajustes se lee al pasar las páginas, sin esperar dos fotogramas por cada una",
          "zh-TW": "設定頁搜尋的索引改成讀完就查，不再為十四次換頁各等兩幀",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "索引已在核对时，底部不再说结果会逐步完整，改为显示核对中",
          en: "While the index is being checked the footer says so instead of claiming results are incomplete",
          ja: "索引の確認中は「結果が不完全」ではなく確認中と表示します",
          es: "Mientras se comprueba el índice, el pie lo dice en vez de avisar de resultados incompletos",
          "zh-TW": "索引已在核對時，底部不再說結果會逐步完整，改為顯示核對中",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "索引建好那一刻自动重跑当前查询，结果与提示一起更新",
          en: "The query on screen re-runs the moment the index finishes, results and note together",
          ja: "索引が完成した瞬間に表示中のクエリを再実行し、結果と注記を更新します",
          es: "La consulta en pantalla se repite al terminar el índice, con resultados y aviso",
          "zh-TW": "索引建好那一刻自動重跑目前查詢，結果與提示一起更新",
        },
      },
    ],
  },
  {
    version: "1.7.32",
    date: "2026-12-25",
    title: {
      zh: "更新提示与未保存圆点会自己出现，不再凭空冒出来",
      en: "Update notices and the unsaved dot announce themselves instead of just being there",
      ja: "更新の通知と未保存の点が、自ら現れるようになりました",
      es: "Los avisos de actualización y el punto de cambios sin guardar se anuncian al aparecer",
      "zh-TW": "更新提示與未儲存圓點會自己出現，不再憑空冒出來",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "启动器的更新条出现时上浮 6px 淡入，一眼看到",
          en: "The launcher's update strip rises 6 px as it fades in, so it is seen",
          ja: "ランチャーの更新バーは 6px 浮き上がりながら現れ、目に入ります",
          es: "La franja de actualización sube 6 px al aparecer y se ve",
          "zh-TW": "啟動器的更新列出現時上浮 6px 淡入，一眼看到",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "设置页顶部的更新条与关于页的新版本块同一节拍",
          en: "The settings update strip and the About pane's new-version block share that beat",
          ja: "設定の更新バーと「バージョン情報」の新版ブロックも同じテンポです",
          es: "La franja de ajustes y el bloque de nueva versión comparten ese compás",
          "zh-TW": "設定頁頂部的更新列與關於頁的新版本區塊同一節拍",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "侧栏未保存圆点从四成放大到位，视线在编辑器里也能察觉",
          en: "The rail's unsaved dot grows from 40% so it is caught while typing",
          ja: "未保存の点は 40% から拡大し、入力中でも気づけます",
          es: "El punto de cambios crece desde el 40% y se nota mientras se escribe",
          "zh-TW": "側欄未儲存圓點從四成放大到位，視線在編輯器裡也能察覺",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "空态与结果行不参与这类入场，输入时不会闪",
          en: "Empty states and result rows stay out of it: no flicker while typing",
          ja: "空状態や結果行は対象外なので、入力中にちらつきません",
          es: "Los estados vacíos y las filas quedan fuera: nada parpadea al escribir",
          "zh-TW": "空態與結果列不參與這類入場，輸入時不會閃",
        },
      },
    ],
  },
  {
    version: "1.7.31",
    date: "2026-12-24",
    title: {
      zh: "面板与设置页换页不再硬切：新的一层淡入到位",
      en: "Panels and settings pages stop cutting: the new layer fades in",
      ja: "パネルと設定ページの切り替えを硬切からフェードへ",
      es: "Paneles y páginas de ajustes dejan de cortar: la capa nueva entra con fundido",
      "zh-TW": "面板與設定頁換頁不再硬切：新的一層淡入到位",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "切换面板时新面板淡入到位，不再整块硬切",
          en: "A panel fades in when it takes over instead of appearing between two frames",
          ja: "パネル切り替え時に新しいパネルがフェードインし、瞬間的な差し替えをやめました",
          es: "El panel nuevo entra con un fundido en vez de aparecer de golpe",
          "zh-TW": "切換面板時新面板淡入到位，不再整塊硬切",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "设置页换页共用同一个进场，两个窗口节奏一致",
          en: "Settings pages use the same entrance, so both windows switch in one rhythm",
          ja: "設定ページも同じ登場を使い、両ウィンドウの切替が同じリズムになりました",
          es: "Las páginas de ajustes usan la misma entrada: ambas ventanas cambian al mismo ritmo",
          "zh-TW": "設定頁換頁共用同一個進場，兩個視窗節奏一致",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "搜索条图标与侧栏行按下去有回弹",
          en: "Icons in the search bar and rows in the settings rail answer a press",
          ja: "検索バーのアイコンと設定の行が押下に反応するようになりました",
          es: "Los iconos de la barra y las filas de ajustes responden al pulsarlos",
          "zh-TW": "搜尋列圖示與側欄列按下去有回彈",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "换页只让新层入场，不会出现两套文字重影",
          en: "Only the incoming layer is animated: no ghost of the old page underneath",
          ja: "登場する層だけを動かし、旧ページの残像が出ないようにしました",
          es: "Solo entra la capa nueva: sin la sombra de la página anterior",
          "zh-TW": "換頁只讓新層入場，不會出現兩套文字重影",
        },
      },
    ],
  },
  {
    version: "1.7.30",
    date: "2026-12-24",
    title: {
      zh: "动效收成六档节拍：选中、提示、进度各有自己的时长",
      en: "Motion runs on six durations now: selection, toasts and progress each keep their own tempo",
      ja: "モーションを 6 段階に集約：選択・通知・進捗がそれぞれのテンポで動きます",
      es: "El movimiento usa seis duraciones: selección, avisos y progreso con su propio tempo",
      "zh-TW": "動效收成六檔節拍：選中、提示、進度各有自己的時長",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "九处散落的动效时长归位到六档令牌，改节拍只需改一处",
          en: "Nine loose durations now come from six tokens, so a change of tempo is one edit",
          ja: "散らばっていた 9 か所の再生時間を 6 段階のトークンに集約：テンポの変更は 1 か所で済みます",
          es: "Nueve duraciones sueltas pasan a seis tokens: cambiar el tempo es una sola edición",
          "zh-TW": "九處散落的動效時長歸位到六檔令牌，改節拍只需改一處",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "选中行进退分成两个时长：旧行先清、新行后落，连按方向键不再两行同亮",
          en: "A row leaves the selection faster than it joins, so a held arrow key never lights two rows",
          ja: "選択の離脱を進入より速く：矢印キーを押し続けても二行が同時に光りません",
          es: "La fila sale de la selección antes de que entre la siguiente: mantener la flecha ya no enciende dos",
          "zh-TW": "選中列進退分成兩個時長：舊列先清、新列後落，連按方向鍵不再兩列同亮",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "提示条消失改为淡出，不再到点硬切",
          en: "Toasts fade out instead of vanishing the moment their hold ends",
          ja: "通知は保持時間の終わりに消えるのではなく、フェードで去ります",
          es: "Los avisos se desvanecen en vez de desaparecer de golpe al agotarse su tiempo",
          "zh-TW": "提示條消失改為淡出，不再到點硬切",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "进度条改为线性推进，不再忽快忽慢地假装在动",
          en: "Progress bars advance linearly instead of easing, which read as stalling",
          ja: "進捗バーは加減速せず一定速度で進みます：止まったように見えなくなりました",
          es: "Las barras de progreso avanzan de forma lineal: ya no parecen atascarse",
          "zh-TW": "進度條改為線性推進，不再忽快忽慢地假裝在動",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "开启减少动态后加载指示真正停住，此前每秒空转上千次",
          en: "With reduced motion on, loading indicators stop instead of spinning a thousand times a second",
          ja: "「視差効果を減らす」で読み込み表示が実際に停止：以前は毎秒千回転していました",
          es: "Con movimiento reducido los indicadores se detienen: antes giraban mil veces por segundo",
          "zh-TW": "開啟減少動態後載入指示真正停住，此前每秒空轉上千次",
        },
      },
    ],
  },
  {
    version: "1.7.29",
    date: "2026-12-24",
    title: {
      zh: "设置页有了搜索，14 页里那一行一步就到",
      en: "Settings has a search: the one row among 14 pages is one step away",
      ja: "設定に検索が付き、14 ページのうちの一行へ一歩で届きます",
      es: "Ajustes ya tiene búsqueda: la fila entre 14 páginas queda a un paso",
      "zh-TW": "設定頁有了搜尋，14 頁裡那一行一步就到",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "标题栏新增设置搜索：输入关键词扫描全部 14 页，点结果直达并标出那一行",
          en: "The title bar searches every setting: 14 pages are walked, and a hit opens its page with the row marked",
          ja: "タイトルバーから全設定を検索：14 ページを走査し、結果を選ぶとその行を強調して開きます",
          es: "La barra de título busca en todos los ajustes: recorre 14 páginas y abre la fila señalada",
          "zh-TW": "標題列新增設定搜尋：輸入關鍵詞掃描全部 14 頁，點結果直達並標出那一行",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "开关改为标准 switch 语义，读屏能念出所属设置，点标签文字也能切换",
          en: "Switches now carry switch semantics: screen readers name the setting, and the label toggles too",
          ja: "スイッチを標準の switch セマンティクスに変更：読み上げが設定名を伝え、ラベルを押しても切り替わります",
          es: "Los interruptores usan semántica switch: el lector anuncia el ajuste y la etiqueta también cambia el valor",
          "zh-TW": "開關改為標準 switch 語意，讀屏能念出所屬設定，點標籤文字也能切換",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "常用预设改为等宽三列，第二行不再错位，最长的组合键不再被截断",
          en: "Preset chords sit on an even three-column grid: the second line lines up and no chord is cut",
          ja: "プリセットは等幅 3 列に：2 行目がそろい、長い組み合わせも切れません",
          es: "Los atajos predefinidos van en tres columnas iguales: la segunda línea queda alineada y nada se corta",
          "zh-TW": "常用預設改為等寬三欄，第二行不再錯位，最長的組合鍵不再被截斷",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "快捷键表补上剪贴板的回车复制、Del 与 P，以及全部应用的翻页与首尾键",
          en: "The shortcut table lists the clipboard keys (Enter, Del, P) and the app browser's paging keys",
          ja: "ショートカット表にクリップボードの Enter・Del・P と、アプリ一覧のページ送りキーを追加",
          es: "La tabla de atajos incluye las teclas del portapapeles (Enter, Del, P) y las de paginación",
          "zh-TW": "快速鍵表補上剪貼簿的 Enter 複製、Del 與 P，以及全部應用的翻頁與首尾鍵",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "无结果提示补上 type:、size:、path: 三条早就支持却没示人的写法",
          en: "The empty-state hint now shows type:, size: and path:, three filters that were supported but never printed",
          ja: "該当なしのヒントに type:・size:・path: を追加：以前から使えるのに示されていませんでした",
          es: "La ayuda sin resultados muestra type:, size: y path:, filtros que ya existían sin aparecer en pantalla",
          "zh-TW": "無結果時的語法提示補上 type:、size:、path: 三條一直在用卻從沒示人的寫法",
        },
      },
    ],
  },  {
    version: "1.7.28",
    date: "2026-12-24",
    title: {
      zh: "窄窗口里路径与翻页键位都不再消失",
      en: "In a narrow window the path and the paging keys both stay",
      ja: "狭いウィンドウでもパスとページ送りキーが消えません",
      es: "En una ventana estrecha la ruta y las teclas de página se quedan",
      "zh-TW": "窄視窗裡路徑與翻頁鍵位都不再消失",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "列表行副标题在窄分栏折成两行，收藏夹路径与引擎地址保留结尾",
          en: "A row's subtitle wraps to two lines in a narrow lane, so a favorite's path and an engine's address keep their tail",
          ja: "狭い欄では行の副題が二行に折り返し、お気に入りのパスや検索エンジンのアドレスの末尾が残ります",
          es: "En una columna estrecha el subtítulo de la fila pasa a dos líneas, y la ruta del favorito y la dirección del motor conservan su final",
          "zh-TW": "列表列副標題在窄分欄折成兩行，收藏夾路徑與引擎網址保留結尾",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "全部应用面板头在窄窗口保留翻页键位提示，不再整块消失",
          en: "The installed-app panel head keeps its paging keys in a narrow window instead of dropping the whole cluster",
          ja: "狭いウィンドウでも「すべてのアプリ」の見出しにページ送りキーの表示が残ります",
          es: "La cabecera del panel de todas las aplicaciones conserva las teclas de página en una ventana estrecha",
          "zh-TW": "「全部應用」面板標題在窄視窗保留翻頁鍵位提示，不再整塊消失",
        },
      },
    ],
  },
  {
    version: "1.7.27",
    date: "2026-12-24",
    title: {
      zh: "窄窗口设置页：开关与键位提示回到标签同一行",
      en: "In a narrow window the switch and the key hint sit beside their label again",
      ja: "狭いウィンドウでもスイッチとキーのヒントがラベルの隣に戻ります",
      es: "En una ventana estrecha el interruptor y la pista de tecla vuelven junto a su etiqueta",
      "zh-TW": "窄視窗設定頁：開關與鍵位提示回到標籤同一行",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "开关、键位提示、单个按钮不再独占一行，同尺寸窗口一屏多看三四行",
          en: "A switch, a key hint or a lone button keeps the label line, so a short window shows three or four more settings at once",
          ja: "スイッチ・キーのヒント・単独ボタンはラベルと同じ行に残り、同じ大きさのウィンドウで三、四行多く見えます",
          es: "El interruptor, la pista de tecla y un botón suelto comparten la línea de la etiqueta, y en una ventana corta se ven tres o cuatro ajustes más",
          "zh-TW": "開關、鍵位提示、單個按鈕不再獨佔一行，同尺寸視窗一屏多看三四行",
        },
      },
    ],
  },
  {
    version: "1.7.26",
    date: "2026-12-24",
    title: {
      zh: "列表行的按钮在窄分栏换到下一行，名字保住完整",
      en: "List-row buttons drop to their own line, so the name survives",
      ja: "狭い欄では行のボタンが次の行へ回り、名前が欠けません",
      es: "Los botones de la fila bajan a su propia línea y el nombre se conserva",
      "zh-TW": "列表列的按鈕在窄分欄換到下一行，名字保住完整",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "分栏窄于 390 像素时动作按钮独占一行靠右，标题列从 118 像素回到 252",
          en: "Under a 390px lane the actions take a line of their own on the right, and the title column goes from 118px back to 252",
          ja: "欄が 390 ピクセル未満では操作ボタンが右寄せで一行を占め、題名の欄は 118 から 252 ピクセルに戻ります",
          es: "Con una columna menor de 390 px los botones ocupan su propia línea a la derecha, y la columna del título pasa de 118 a 252 px",
          "zh-TW": "分欄窄於 390 像素時動作按鈕獨佔一行靠右，標題欄從 118 像素回到 252",
        },
      },
    ],
  },
  {
    version: "1.7.25",
    date: "2026-12-24",
    title: {
      zh: "窄分栏里标签不再被压成一字一列",
      en: "A label never collapses into a one-character column",
      ja: "狭い欄でもラベルが一字ずつ縦積みになりません",
      es: "La etiqueta no se convierte en una columna de un carácter",
      "zh-TW": "窄分欄裡標籤不再被壓成一字一列",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "分栏变窄时标签保留可读宽度，控件换到下一行，不再越出卡片",
          en: "When the lane narrows the label keeps a readable width, and the control takes the next line instead of crossing the card",
          ja: "欄が狭くなるとラベルは読める幅を保ち、操作子は次の行に回ってカードからはみ出しません",
          es: "Al estrecharse la columna la etiqueta conserva un ancho legible, y el control pasa a la línea siguiente en vez de salir de la tarjeta",
          "zh-TW": "分欄變窄時標籤保留可讀寬度，控制項換到下一行，不再越出卡片",
        },
      },
    ],
  },
  {
    version: "1.7.24",
    date: "2026-12-24",
    title: {
      zh: "字母条不再断档，底色也不再是另一条带子",
      en: "The letter band never breaks off, and its fill is the card's own",
      ja: "見出しの帯が途切れず、色もカードのものになりました",
      es: "La franja de letras no se corta y su color es el de la tarjeta",
      "zh-TW": "字母條不再斷檔，底色也不再是另一條帶子",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "两组之间原本空出十像素没有字母；现在下一条接住上一条，顶边始终有字母",
          en: "Ten pixels between two groups carried no letter at all. The next band now meets the outgoing one, so the edge always shows the group being read",
          ja: "2 つの区切りの間に見出しのない 10 ピクセルがありました。次の帯が前の帯に続くようになり、常に読んでいる区切りが出ます",
          es: "Entre dos grupos había diez píxeles sin ninguna letra. Ahora la franja siguiente alcanza a la anterior y el borde siempre muestra el grupo en lectura",
          "zh-TW": "兩組之間原本空出十像素沒有字母；現在下一條接住上一條，頂邊始終有字母",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "字母条底色改成所在卡片的颜色，深色主题下不再出现深色横带",
          en: "The band is filled with the card it sits on instead of the page, so dark themes no longer draw a darker stripe across the wall",
          ja: "帯の塗りをページ色ではなく載っているカードの色にしたため、暗いテーマでも濃い横縞が出ません",
          es: "La franja se pinta con la tarjeta que la contiene y no con la página, así que los temas oscuros ya no dibujan una banda más oscura",
          "zh-TW": "字母條底色改成所在卡片的顏色，深色主題下不再出現深色橫帶",
        },
      },
    ],
  },  {
    version: "1.7.23",
    date: "2026-12-24",
    title: {
      zh: "两组交界处的读数不再跳回第一个字母",
      en: "The readout holds through the seam between two buckets",
      ja: "2 つの区切りの間でも読み取りが最初の文字に戻りません",
      es: "La lectura ya no vuelve a la primera letra en el límite entre grupos",
      "zh-TW": "兩組交界處的讀數不再跳回第一個字母",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "两组交界处没有字母钉住时，右上角读数不再跳回第一个字母",
          en: "Between two runs no letter is pinned for a moment, and the readout fell back to the first bucket; it now names the one just above",
          ja: "2 つの区切りの間は見出しが固定されない一瞬があり、読み取りが最初の区切りへ戻っていました",
          es: "Entre dos grupos no hay letra fijada por un instante y la lectura volvía a la primera; ahora nombra la que acaba de salir",
          "zh-TW": "兩組交界處沒有字母釘住時，右上角讀數不再跳回第一個字母",
        },
      },
    ],
  },
  {
    version: "1.7.22",
    date: "2026-12-24",
    title: {
      zh: "滚过去的字母头不再压着一排图标底",
      en: "The pinned letter no longer sits on a strip of icon bottoms",
      ja: "固定された見出しがアイコンの下端を押さえなくなりました",
      es: "La letra fijada ya no se apoya sobre un borde de iconos",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "字母头带着上内距吸顶，钉住后多 25px 白带，底下那排只剩 17px 图标底",
          en: "The pinned letter carried the scroller's top padding with it: 25px of blank under the row, and the tiles beneath cut to a 17px strip",
          ja: "見出しが余白ごと固定され、行の下に 25px の空白と、17px だけ残るアイコン列が生まれていました",
          es: "La letra fijada arrastraba el relleno superior: 25px en blanco y las fichas de abajo cortadas a 17px",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "空白改由条目组承担，字母头只 14px、贴住筛选行，滚过去的是整行瓦片",
          en: "The air now belongs to the run: the band is 14px, flush under the row, and whole tiles scroll past it",
          ja: "余白はまとまり側に移し、見出しは 14px で行の下に密着、通過するのは行まるごとのタイルです",
          es: "El aire pasa al grupo: la banda mide 14px, pegada bajo la fila, y pasan fichas enteras",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "门禁加一条：钉住的字母头不得超过 22px；撤掉改动立刻红在 43px",
          en: "Gate check: a pinned band may not exceed 22px — undo the change and it reads 43px",
          ja: "検査を追加し、固定見出しは 22px 以下に。変更を戻すと 43px で赤になります",
          es: "Control nuevo: la banda fijada no pasa de 22px; al revertir marca 43px",
        },
      },
    ],
  },
  {
    version: "1.7.21",
    date: "2026-12-24",
    title: {
      zh: "筛选行问分栏宽度，不再问窗口宽度",
      en: "The filter row asks its own lane, not the window",
      ja: "絞り込み行は窓ではなく自分の列幅を見ます",
      es: "La fila de filtros mira su columna, no la ventana",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "760 宽窗口侧栏展开后分栏只剩 440，筛选行按窗口算，溢出 15px",
          en: "With the sidebar out a 760 window leaves a 440 lane, but the row sized itself by the window and ran 15px over",
          ja: "サイドバー展開時の幅 760 では列が 440 しかなく、行は窓幅で判断して 15px あふれていました",
          es: "Con la barra abierta, una ventana de 760 deja 440 de columna, pero la fila medía la ventana y sobraba 15px",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "520 宽窗口里「跳到字母」整块画到面板外，右侧被切掉 51px",
          en: "At 520 wide the jump control was painted outside the board, 51px of it cut off",
          ja: "幅 520 ではジャンプ操作が板の外へ描かれ、右側 51px が切れていました",
          es: "A 520 de ancho el salto se dibujaba fuera del panel y perdía 51px por la derecha",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "断点改为量分栏：360 收起文案与计数，340 让输入框再收窄，仍不折行",
          en: "Breakpoints now measure the lane: at 360 the label and count go, at 340 the field narrows, and the row stays one line",
          ja: "分岐点は列幅を測ります。360 でラベルと件数を畳み、340 で入力欄が縮み、1 行のままです",
          es: "Los cortes miden la columna: a 360 se van la etiqueta y el recuento, a 340 el campo se estrecha y la fila sigue en una línea",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "门禁加两条：把分栏就地压到 360 与 340 必须仍放得下，撤掉容器上下文即红",
          en: "Two gate checks squeeze the lane to 360 and 340 in place and require the row to still fit",
          ja: "検査を 2 項追加し、列を 360 と 340 に絞っても収まることを確かめます",
          es: "Dos controles nuevos estrechan la columna a 360 y 340 y exigen que la fila siga cabiendo",
        },
      },
    ],
  },
  {
    version: "1.7.20",
    date: "2026-12-24",
    title: {
      zh: "滚进应用墙，筛选与跳转仍在手边",
      en: "Deep in the app wall, the filter and jump stay in reach",
      ja: "アプリ一覧の奥でも絞り込みとジャンプが手元に",
      es: "En el muro de apps, el filtro y el salto siguen a mano",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "滚过一屏后筛选行、计数与跳到字母都被滚走，只剩一个点不动的字母头",
          en: "Past one screen the filter row, the count and the jump were gone, leaving a head that could be read but not used",
          ja: "1 画面スクロールすると絞り込み行も件数もジャンプも消え、読むだけの見出しだけが残りました",
          es: "Tras una pantalla desaparecían el filtro, el recuento y el salto, y quedaba una cabecera que solo se podía leer",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "筛选行改为吸顶，滚动时停在视口上沿并压住走过的瓦片",
          en: "The filter row now pins to the edge and covers the tiles passing under it",
          ja: "絞り込み行を固定し、スクロール中は上端に留まって通過するタイルを覆います",
          es: "La fila de filtros se fija al borde y cubre las fichas que pasan por debajo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "字母头、按字母跳转与键盘滚动都改为停在筛选行下方，不再被压住",
          en: "The letter head, the jump and keyboard scrolling all come to rest under that row instead of behind it",
          ja: "見出し・ジャンプ・キーボード移動はすべてその行の下に収まり、隠れなくなりました",
          es: "La cabecera, el salto y el desplazamiento por teclado se detienen bajo esa fila, no detrás",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "门禁加三条：吸顶位置、字母头落点、跳转落点，撤掉吸顶即红",
          en: "Three gate checks: where the row pins, where the head rests, where a jump lands",
          ja: "検査を 3 項追加し、固定位置・見出しの停止位置・ジャンプの着地点を見ます",
          es: "Tres controles nuevos: dónde se fija la fila, dónde para la cabecera y dónde cae el salto",
        },
      },
    ],
  },
  {
    version: "1.7.19",
    date: "2026-12-24",
    title: {
      zh: "窄窗的筛选行与首行瓦片都留在原位",
      en: "The filter row and the first row of tiles stay put",
      ja: "狭い窓でも絞り込み行と 1 行目が収まります",
      es: "La fila de filtros y la primera fila se quedan en su sitio",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "660 宽筛选行溢出 3px，「跳到字母」被整块挤到第二行、白占 33px",
          en: "At 660 wide the row ran 3px over: the jump control dropped to a line of its own and took 33px",
          ja: "幅 660 で 3px あふれ、ジャンプ操作が 2 行目へ落ちて 33px を空費していました",
          es: "A 660 de ancho la fila sobraba 3px: el salto caía a una línea propia y gastaba 33px",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "筛选行不再折行：余地由输入框让出，630 以下才收起文案，选择器带悬停说明",
          en: "The row never wraps now: the field gives up the slack, the label only goes under 630, the select keeps a tooltip",
          ja: "絞り込み行は折り返さず、余白は入力欄が受け持ち、630 未満でのみラベルを畳みます",
          es: "La fila ya no se parte: el campo cede el espacio y la etiqueta solo se oculta bajo 630",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "窗口高 560 以下收窄段落间距，660×468 首行瓦片完整落在可视区内",
          en: "Under 560 high the pane's paragraph gap tightens, so a full row of tiles fits at 660×468",
          ja: "高さ 560 未満では段落の間隔を詰め、660×468 でも 1 行目が収まります",
          es: "Bajo 560 de alto el hueco del párrafo se ajusta y una fila completa cabe a 660×468",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "门禁加三条：筛选行一行、不横向溢出、首行瓦片整个在视口内",
          en: "Three more gate checks: one-line row, no sideways overflow, first row of tiles inside the viewport",
          ja: "検査を 3 項追加し、1 行であること、横あふれなし、1 行目が画面内に収まることを見ます",
          es: "Tres controles más: fila de una línea, sin desborde lateral y primera fila dentro de la vista",
        },
      },
    ],
  },
  {
    version: "1.7.18",
    date: "2026-12-24",
    title: {
      zh: "应用墙的瓦片不再越挤越窄",
      en: "Tiles stop shrinking as the window widens",
      ja: "窓を広げてもタイルが細りません",
      es: "Las casillas dejan de estrecharse al ensanchar la ventana",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "窗口越宽、瓦片越窄：一排六格时名字只剩 90px，51 个名字被两行截断",
          en: "A wider window meant narrower tiles: six per row left a 90px name box and cut 51 names at the second line",
          ja: "窓を広げるほどタイルが細くなり、1 列 6 枚では名前の幅が 90px、51 件が 2 行目で切れていました",
          es: "Una ventana más ancha daba casillas más estrechas: seis por fila dejaban 90px al nombre y cortaban 51 nombres",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "底宽 140 改 200：名字稳拿 163px，折行 123 降到 42",
          en: "The tile floor moves from 140 to 200: the name keeps 163px, wrapped names go from 123 to 42",
          ja: "タイルの下限を 140 から 200 へ。名前の幅は 163px を保ち、折り返しは 123 件から 42 件へ",
          es: "El mínimo de la casilla pasa de 140 a 200: el nombre conserva 163px y los cortes bajan de 123 a 42",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "图标 26 改 32，与外壳其它应用面一致，仍取自 48px 的图标",
          en: "Icons go from 26 to 32, matching the shell's other app surfaces and still drawn from 48px sources",
          ja: "アイコンを 26 から 32 へ。シェルの他のアプリ面と揃い、48px の素材のまま鮮明です",
          es: "Los iconos pasan de 26 a 32, como el resto de superficies de la carcasa y aún desde fuentes de 48px",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "门禁新增一态：三档窗口下量瓦片宽、名字宽、图标与折行数",
          en: "One more gate state measures tile width, name room, icon size and wrapped names at three window sizes",
          ja: "検査を 1 項追加し、3 つの窓幅でタイル幅・名前の幅・アイコン・折り返し数を測ります",
          es: "Un control más mide ancho de casilla, hueco del nombre, icono y cortes en tres tamaños de ventana",
        },
      },
    ],
  },
  {
    version: "1.7.17",
    date: "2026-12-24",
    title: {
      zh: "应用页可按字母直达",
      en: "Jump straight to a letter",
      ja: "頭文字から直接移動",
      es: "Salto directo a una letra",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "应用页筛选框下面加一排字母，点哪一个就跳到哪一段，滚到哪里哪个字母点亮",
          en: "A row of letters under the filter: one press opens that run, and the letter of the run being read stays lit",
          ja: "絞り込み欄の下に文字の列を置き、押した区切りへ移動。読んでいる区切りの文字が点灯します",
          es: "Una fila de letras bajo el filtro: al pulsar una se abre su tramo y la del tramo en curso queda encendida",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "字母条左右键可走，键盘按回来不必逐个 Tab",
          en: "Left and right walk the letters, so reaching one needs no run of Tab presses",
          ja: "左右キーで文字の列を移動でき、Tab を連打せずに済みます",
          es: "Las flechas recorren las letras, sin una ristra de Tabs para llegar a una",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "跳过去的段头正好停在顶边，第一块瓦片就是该字母的第一项",
          en: "The target letter stops at the top edge, with its first tile on the arrow keys' cursor",
          ja: "移動先の見出しは上端に止まり、その文字の 1 枚目にキーのカーソルが乗ります",
          es: "La letra de destino queda en el borde superior y su primera casilla bajo el cursor de flechas",
        },
      },
    ],
  },  {
    version: "1.7.16",
    date: "2026-12-24",
    title: {
      zh: "应用页按行走、按屏翻",
      en: "Row and page steps in the apps grid",
      ja: "アプリ一覧を行・ページ単位で移動",
      es: "Pasos por fila y por página en la cuadrícula",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "应用页的 ↓ 只往旁边挪一格：网格分成字母段后列数被读成 1，现在一步一行",
          en: "Down moved one tile sideways: the column count read as 1 once the wall was split by letter, and now a press is a row",
          ja: "下キーが隣の 1 枚へしか動かず、列数が 1 と読まれていました。今は 1 回で 1 行進みます",
          es: "Abajo movía una casilla al lado porque el recuento de columnas leía 1; ahora una pulsación es una fila",
        },
      },
      {
        kind: "new",
        text: {
          zh: "同一片网格补上 PgUp / PgDn 翻屏，与启动器里的全部应用一致",
          en: "PageUp and PageDown page through the same grid, as the launcher's app list already did",
          ja: "同じ一覧に PgUp / PgDn を追加し、ランチャーの一覧と揃えました",
          es: "PgUp y PgDn pasan de página en la misma cuadrícula, igual que en el lanzador",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "翻过去的瓦片一定落在可视范围内，不会被吸住的段头压住",
          en: "A tile reached by key lands inside the view, clear of the pinned letter",
          ja: "キーで移動したタイルは必ず表示範囲に入り、貼り付いた見出しに隠れません",
          es: "La casilla alcanzada por teclado queda a la vista, libre de la cabecera fijada",
        },
      },
    ],
  },
  {
    version: "1.7.15",
    date: "2026-12-24",
    title: {
      zh: "应用按首字母分段",
      en: "Apps grouped by letter",
      ja: "アプリを頭文字で区切る",
      es: "Aplicaciones por letra inicial",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "应用页按首字母分段，每段开头给一个字母，滚到哪一段就停在哪一段",
          en: "The apps page is split by initial, with a letter at the head of each run",
          ja: "アプリのページを頭文字で区切り、各区切りの先頭に文字を置きました",
          es: "La página de aplicaciones se divide por inicial, con una letra al frente de cada tramo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "段头贴着页面上沿，翻过一整段之前它一直在，不用回头找自己在哪",
          en: "The head stays on the top edge for as long as that run is being read",
          ja: "区切りの見出しは上端に貼り付き、その区切りを読み終えるまで残ります",
          es: "La cabecera se queda en el borde superior mientras se lee ese tramo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "段序走 A 到 Z，数字打头，认不出字母的收在最后一段",
          en: "Runs walk A to Z, digits lead, and anything without a letter lands last",
          ja: "区切りは A から Z へ進み、数字が先頭、文字の取れないものは最後にまとまります",
          es: "Los tramos van de A a Z, los dígitos primero y lo que no tiene letra al final",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "筛选之后分段跟着剩下的瓦片重算，不再留空段",
          en: "A filter recomputes the runs from what is left, leaving no empty head",
          ja: "絞り込みの後は残ったタイルで区切りを引き直し、空の見出しは残りません",
          es: "El filtro recalcula los tramos con lo que queda y no deja cabeceras vacías",
        },
      },
    ],
  },
  {
    version: "1.7.14",
    date: "2026-12-24",
    title: {
      zh: "应用可以直接启动",
      en: "Apps launch from the grid",
      ja: "一覧からアプリを起動できます",
      es: "Las aplicaciones se lanzan desde la cuadrícula",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "应用页的瓦片重新变成可点的入口，点下去就打开那个程序",
          en: "Tiles on the apps page are clickable entries again: a press opens that program",
          ja: "アプリのページのタイルが押せる入口に戻り、押すとそのプログラムが開きます",
          es: "Las tarjetas de la página de aplicaciones vuelven a ser entradas: pulsar abre ese programa",
        },
      },
      {
        kind: "new",
        text: {
          zh: "点过之后瓦片自己回一句「已启动」，打不开时改说「打不开」",
          en: "The tile answers with a short pill — launched, or could not open",
          ja: "押したタイルは「起動しました」と短く返し、開けないときは「開けません」と伝えます",
          es: "La tarjeta responde con una etiqueta breve: iniciada o no se puede abrir",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "整片网格的瓦片高度统一，行与行不再高低参差",
          en: "Every tile in the grid holds one height, so no row stands taller than its neighbour",
          ja: "一覧のタイルは高さが揃い、行ごとの高低差がなくなりました",
          es: "Todas las tarjetas comparten una altura y ninguna fila queda más alta que la de al lado",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "网格只占一个 Tab 停靠点，方向键在瓦片间走动，Home 与 End 跳两端",
          en: "The whole grid is one tab stop; the arrows walk the tiles and Home and End jump to the ends",
          ja: "一覧全体でタブの停止位置は 1 つだけ。矢印キーでタイルを移動し、Home と End で端へ飛びます",
          es: "La cuadrícula ocupa un solo punto de tabulación; las flechas recorren las tarjetas y Home y End van a los extremos",
        },
      },
    ],
  },
  {
    version: "1.7.13",
    date: "2026-12-24",
    title: {
      zh: "过滤不再是死路",
      en: "Filtering is no longer a dead end",
      ja: "絞り込みが行き止まりになりません",
      es: "Filtrar ya no es un callejón sin salida",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "命令、引擎、应用、收藏夹四处共用同一套过滤行，计数与 Esc 口径一致",
          en: "Commands, engines, apps and favourites share one filter row, with the same counting and Esc behaviour",
          ja: "コマンド・エンジン・アプリ・お気に入りの 4 か所が同じ絞り込み行を使い、件数表示と Esc の扱いも揃いました",
          es: "Comandos, buscadores, aplicaciones y favoritos comparten una misma fila de filtro, con el mismo recuento y el mismo Esc",
        },
      },
      {
        kind: "new",
        text: {
          zh: "一条都没命中时，空态里直接给出「清除过滤」，不必回去删字",
          en: "With zero hits the empty state offers a clear-filter button, so the field need not be emptied by hand",
          ja: "一件も一致しないときは、空の表示に「絞り込みを解除」が出るので、入力欄を消して回る必要がありません",
          es: "Sin ninguna coincidencia, el estado vacío ofrece quitar el filtro en el sitio, sin borrar el texto a mano",
        },
      },
      {
        kind: "new",
        text: {
          zh: "收藏夹超过八条也有过滤框，按名称与路径筛，固定项留在原处",
          en: "Favourites past eight rows get a filter too, matching name and path, while pinned rows stay put",
          ja: "お気に入りも 8 件を超えると絞り込み欄が出て、名前とパスで探せます（固定項目はそのまま）",
          es: "Los favoritos con más de ocho filas también se filtran por nombre y ruta, y los fijados no se mueven",
        },
      },
    ],
  },
  {
    version: "1.7.12",
    date: "2026-12-24",
    title: {
      zh: "长列表可以就地过滤",
      en: "Long lists can be filtered in place",
      ja: "長いリストは、その場で絞り込めます",
      es: "Las listas largas se pueden filtrar en el sitio",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "命令列表超过八条时出现过滤框，按名称、关键字或目标筛选",
          en: "A filter box appears once the command list passes eight rows, matching name, keyword or target",
          ja: "コマンドが 8 件を超えると絞り込み欄が出て、名前・キーワード・対象で探せます",
          es: "Con más de ocho comandos aparece un cuadro de filtro por nombre, palabra clave u objetivo",
        },
      },
      {
        kind: "new",
        text: {
          zh: "过滤时显示命中条数，Esc 一次清空",
          en: "While filtering, the match count is shown and Esc clears the field",
          ja: "絞り込み中は件数を表示し、Esc で一度に解除できます",
          es: "Al filtrar se muestra cuántos coinciden y Esc vacía el campo",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "正在编辑的行不会被过滤掉，改到一半的命令不会消失",
          en: "A row being edited is never filtered away, so a half-typed command stays on screen",
          ja: "編集中の行は絞り込みで消えず、入力途中のコマンドが画面から外れません",
          es: "La fila en edición no se filtra: un comando a medio escribir sigue a la vista",
        },
      },
    ],
  },
  {
    version: "1.7.11",
    date: "2026-12-24",
    title: {
      zh: "每页记住自己读到哪儿",
      en: "Each page reopens where it was left",
      ja: "ページごとに、読んでいた位置を覚えます",
      es: "Cada página se abre en el punto donde se dejó",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "滚到底再切页，新页不再沿用上一页的偏移、标题被顶出屏幕",
          en: "Leaving a scrolled page no longer drops the next one mid-way with its title above the viewport",
          ja: "スクロールしたまま別のページを開いても、見出しが画面の外に外れません",
          es: "Cambiar de página ya no hereda el desplazamiento anterior: el título sigue a la vista",
        },
      },
      {
        kind: "new",
        text: {
          zh: "离开的页面会记住滚动位置，切回来仍在原处",
          en: "A page that was left remembers its offset and reopens exactly there",
          ja: "離れたページはスクロール位置を覚え、戻れば同じ場所に開きます",
          es: "La página que se deja atrás recuerda su posición y se abre ahí al volver",
        },
      },
    ],
  },
  {
    version: "1.7.10",
    date: "2026-12-23",
    title: {
      zh: "写到一半去别的页，回来还在",
      en: "A half-written edit survives a page switch",
      ja: "書きかけの編集は、別のページから戻っても残ります",
      es: "Una edición a medias sobrevive al cambio de página",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "编辑命令或引擎时点了左侧别的页，草稿不再被静默丢弃，切回来内容与校验状态都在",
          en: "Clicking another page while editing a command or engine no longer drops the draft; it is still there on return",
          ja: "編集中に別のページを開いても下書きは消えず、戻れば内容も検証状態も残っています",
          es: "Cambiar de página mientras editas ya no descarta el borrador: al volver sigue ahí",
        },
      },
      {
        kind: "new",
        text: {
          zh: "留有未保存内容的页面在左侧栏挂一个圆点，悬停与读屏都会说明「未保存的修改」",
          en: "A page holding unsaved edits shows a dot on the rail, and the screen reader says 「未保存的修改」",
          ja: "未保存の内容があるページは左側に丸印が付き、「未保存的修改」と読み上げます",
          es: "La página con cambios sin guardar muestra un punto en la barra y se anuncia como 「未保存的修改」",
        },
      },
    ],
  },
  {
    version: "1.7.9",
    date: "2026-12-23",
    title: {
      zh: "删掉的命令不再自己回来",
      en: "A deleted command stays deleted",
      ja: "削除したコマンドは戻ってきません",
      es: "Un comando borrado ya no vuelve solo",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "删光自定义命令、或只删「打开设置」，下次启动都不会再把预设塞回来",
          en: "Clearing the command list, or removing just 「打开设置」, no longer re-seeds presets on the next start",
          ja: "コマンドを全部消しても、「打开设置」だけ消しても、次回起動でプリセットが戻りません",
          es: "Vaciar la lista o borrar solo 「打开设置」 ya no repone los preajustes al reiniciar",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "编辑命令或搜索引擎后保存，底栏留一条「已修改」，Ctrl+Z 换回改动前的版本",
          en: "Saving an edited command or engine leaves an 「已修改」 strip; Ctrl+Z restores the version before",
          ja: "コマンドや検索エンジンの編集を保存すると「已修改」行が残り、Ctrl+Z で元に戻せます",
          es: "Guardar una edición deja una tira 「已修改」 y Ctrl+Z recupera la versión anterior",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "名称为空、目标为空或没有关键字的条目不再能保存，编辑器当场写明缺哪一项",
          en: "A missing name, target or keyword can no longer be saved; the editor names the field",
          ja: "名前・対象・キーワードが空のままでは保存できず、足りない項目をその場で示します",
          es: "Ya no se guarda sin nombre, destino o palabra clave: el editor dice qué falta",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "添加命令先进编辑器，保存后才进列表，启动器里不再出现跑不动的空条目",
          en: "Adding a command opens the editor first; nothing reaches the launcher until it runs",
          ja: "追加は先に編集画面を開き、保存してから一覧に入るので、動かない空項目は残りません",
          es: "Añadir abre primero el editor: nada llega al lanzador hasta que puede ejecutarse",
        },
      },
    ],
  },
  {
    version: "1.7.8",
    date: "2026-12-23",
    title: {
      zh: "删掉的东西留一条撤销",
      en: "A delete leaves one line behind, and a way back",
      ja: "削除した項目は一行だけ残り、元に戻せます",
      es: "Lo borrado deja una línea y una forma de volver",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "收藏夹、命令、搜索引擎与排除项删掉后，底栏留一条撤销，写明删了哪一项",
          en: "Favourites, commands, search engines and exclusions leave an undo strip naming what went",
          ja: "お気に入り、コマンド、検索エンジン、除外項目の削除後に、項目名つきの取り消し行が残ります",
          es: "Favoritos, comandos, buscadores y exclusiones dejan una tira de deshacer con el nombre",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "Ctrl+Z 与撤销条等效；光标在输入框时仍归输入框自己的撤销",
          en: "Ctrl+Z does the same; inside a text field the field keeps its own undo",
          ja: "Ctrl+Z も同じ働きで、入力欄では入力欄自身の取り消しが優先されます",
          es: "Ctrl+Z hace lo mismo; dentro de un campo de texto manda su propio deshacer",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "恢复回到原位置和原来的开关状态，不会把撤销窗口内另删的一项一起带回",
          en: "Restores land in their old place and state, without reviving a second delete",
          ja: "元の位置と状態に戻り、取り消し時間内の別の削除まで戻すことはありません",
          es: "Vuelven a su sitio y estado, sin resucitar otro borrado de la misma ventana",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "删除后不再弹出「已保存」，底栏那条撤销就是唯一的状态",
          en: "No more 已保存 toast after a delete: the strip is the only status",
          ja: "削除後に「已保存」は出ず、取り消し行だけが状態を示します",
          es: "Ya no aparece el aviso de guardado: la tira es el único estado",
        },
      },
    ],
  },
  {
    version: "1.7.7",
    date: "2026-12-23",
    title: {
      zh: "设置窗口打开就能用键盘",
      en: "The settings window is usable from the keyboard the moment it opens",
      ja: "設定ウィンドウは開いた瞬間からキーボードで操作できます",
      es: "La ventana de ajustes se maneja con el teclado al abrirse",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "打开设置后光标就在侧栏，↑↓ 直接换页，不用先按 Tab",
          en: "Focus starts on the rail, so arrows switch pages right away",
          ja: "開いた時点でサイドバーにフォーカスがあり、矢印で移動できます",
          es: "El foco empieza en la barra lateral y las flechas cambian de página",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "标题栏的关闭钮不再抢第一个 Tab，Esc 直接关窗",
          en: "The title-bar close button no longer takes the first Tab; Esc closes",
          ja: "タイトルバーの閉じるボタンは最初の Tab を取らず、Esc で閉じます",
          es: "El botón de cerrar ya no ocupa el primer Tab; Esc cierra",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "侧栏装不下时两端渐隐，看得出下面还有条目",
          en: "A rail that must scroll fades at its edges instead of cutting a row",
          ja: "サイドバーが収まらない時は端がフェードし、続きがあると分かります",
          es: "Si la barra no cabe, sus bordes se difuminan en vez de cortar una fila",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "侧栏分组「关于」改名为「信息」，不再和下面的条目同名",
          en: "The last rail group is named Info, no longer the same as its item",
          ja: "最後のグループ名を「情報」にし、項目名との重複を解消しました",
          es: "El último grupo pasa a llamarse Información y no repite el ítem",
        },
      },
    ],
  },
  {
    version: "1.7.6",
    date: "2026-12-23",
    title: {
      zh: "设置页把「没生效」和「正在跑」写在原处",
      en: "Settings says what did not apply and what is running, in place",
      ja: "設定ページは「効かなかった」「実行中」をその場に書きます",
      es: "Ajustes dice en su sitio qué no se aplicó y qué está en marcha",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "快捷键被占用时，冲突留在那一行的说明里，不再一闪而过",
          en: "A refused shortcut stays on its row instead of a passing toast",
          ja: "使えないショートカットは一瞬の通知ではなく行に残ります",
          es: "Un atajo rechazado se queda en su fila, no en un aviso fugaz",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "只按修饰键录不下快捷键，会直接说缺一个键",
          en: "Modifier-only chords are refused with the reason on the row",
          ja: "修飾キーだけの組み合わせは理由付きで拒否します",
          es: "Las combinaciones solo de modificadores se rechazan con motivo",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "改索引磁盘后立刻进入「正在重建」，不再假装空闲",
          en: "Changing indexed drives shows the rebuild at once, not an idle bar",
          ja: "索引ディスクの変更で即座に「再構築中」を表示します",
          es: "Cambiar los discos muestra la reconstrucción al instante",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "别处启动的重建也能在这页看到进度",
          en: "A rebuild started anywhere is visible on this page too",
          ja: "他の場所で始まった再構築もこのページで見えます",
          es: "Una reconstrucción iniciada en otro sitio también se ve aquí",
        },
      },
    ],
  },
  {
    version: "1.7.5",
    date: "2026-12-23",
    title: {
      zh: "面板里的上下键，走到哪就跟到哪",
      en: "In the tool panels, the list follows the cursor",
      ja: "ツールパネルでは上下キーに一覧が付いてきます",
      es: "En los paneles, la lista sigue al cursor",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "剪贴板与窗口面板的 ↑↓ 会带着列表一起滚",
          en: "↑↓ in the clipboard and window panels scrolls the list along",
          ja: "クリップボードとウィンドウの↑↓で一覧もスクロールします",
          es: "↑↓ en los paneles desplaza la lista junto con el cursor",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "列表还没读到时按方向键，不再把光标丢到没有选中项的位置",
          en: "Arrow keys pressed before the list arrives no longer lose the cursor",
          ja: "一覧の読み込み前の矢印キーでカーソルが消えなくなりました",
          es: "Las flechas antes de cargar la lista ya no pierden el cursor",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "剪贴板底栏标出 Del 删除与 P 固定，两键不再靠猜",
          en: "The clipboard footer names Del and P instead of hiding them",
          ja: "クリップボードのフッターに Del と P を表示します",
          es: "El pie del portapapeles muestra Del y P",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "滚动后被标题栏切掉的那一行改为淡出",
          en: "A row sliced by the panel head fades out instead of being cut",
          ja: "見出しに切られた行は淡く消えるようになりました",
          es: "La fila cortada por el encabezado ahora se desvanece",
        },
      },
    ],
  },
  {
    version: "1.7.4",
    date: "2026-12-23",
    title: {
      zh: "下载更新时，三个界面看到同一条进度",
      en: "One download, one progress bar, in all three windows",
      ja: "更新のダウンロードは三つの画面で同じ進捗を表示します",
      es: "Una descarga, un progreso, en las tres ventanas",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "主界面、快捷切换与设置里显示同一条更新进度",
          en: "The launcher, Quick Switch and settings show the same download",
          ja: "メイン画面・クイック切り替え・設定が同じ進捗を表示します",
          es: "El buscador, Quick Switch y los ajustes muestran la misma descarga",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "隐藏窗口再唤起，正在进行的更新不会消失",
          en: "Hiding the window and opening it again keeps the running update",
          ja: "ウィンドウを隠して再表示しても進行中の更新は消えません",
          es: "Ocultar la ventana y volver a abrirla no borra la actualización",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "下载中的横幅不能关闭，进度与取消始终留在屏幕上",
          en: "A running download cannot be dismissed, so progress and cancel stay",
          ja: "ダウンロード中のバナーは閉じられず、進捗と中止が残ります",
          es: "Una descarga en curso no se puede cerrar: progreso y cancelar siguen ahí",
        },
      },
    ],
  },
  {
    version: "1.7.3",
    date: "2026-12-23",
    title: {
      zh: "没有结果时，底栏只留下用得上的那一条",
      en: "When nothing matches, the footer keeps only the key that still works",
      ja: "結果がないとき、フッターは使える操作だけを残します",
      es: "Cuando no hay resultados, el pie solo muestra la tecla que sirve",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "没有结果时底栏不再列「选择 / 打开 / 定位」",
          en: "The empty result screen no longer lists select, open and locate",
          ja: "結果がないときは選択・開く・場所の案内を出しません",
          es: "Sin resultados ya no se listan seleccionar, abrir y ubicar",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "选中高亮在换行时淡入淡出，不再硬跳",
          en: "The selection fills in and out as it moves instead of jumping",
          ja: "選択のハイライトが移動時に滑らかに切り替わります",
          es: "La selección aparece y desaparece con una transición suave",
        },
      },
    ],
  },
  {
    version: "1.7.2",
    date: "2026-12-23",
    title: {
      zh: "列表在底边淡出，应用列表一屏能看到更多",
      en: "The list fades out at the bottom, and the app browser fits more per screen",
      ja: "リストは下端で淡く消え、アプリ一覧は一度に多く見えます",
      es: "La lista se desvanece al final y el explorador de aplicaciones muestra más",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "滚动到一半的行在底边淡出，不再被切掉半行字",
          en: "A half-scrolled row fades out at the bottom instead of being cut through its text",
          ja: "途中まで見えている行は下端で淡く消え、文字が切れません",
          es: "Una fila a medio desplazar se desvanece en el borde en vez de cortarse",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "应用列表的行更紧凑，一屏多看两三个",
          en: "Rows in the app browser are tighter, so two or three more fit on screen",
          ja: "アプリ一覧の行が詰まり、一度に二三件多く見えます",
          es: "Las filas del explorador son más compactas y caben dos o tres más",
        },
      },
    ],
  },
  {
    version: "1.7.1",
    date: "2026-12-23",
    title: {
      zh: "0 字节的文件显示「0 B」，不再只剩一个日期",
      en: "A zero-byte file reads 0 B instead of showing only a date",
      ja: "0 バイトのファイルは日付だけでなく「0 B」と出ます",
      es: "Un archivo de 0 bytes muestra 0 B en vez de solo la fecha",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "0 字节的文件在结果行显示「0 B」",
          en: "A zero-byte file shows 0 B on its row",
          ja: "0 バイトのファイルは行に「0 B」と出ます",
          es: "Un archivo de 0 bytes muestra 0 B en su fila",
        },
      },
    ],
  },
  {
    version: "1.7.0",
    date: "2026-12-23",
    title: {
      zh: "结果行右侧给出文件大小与修改时间，扩展名不再重复印两遍",
      en: "Result rows show file size and modification time, and the extension is no longer printed twice",
      ja: "結果行の右側にサイズと更新日時が出て、拡張子の二重表示がなくなりました",
      es: "Las filas muestran tamaño y fecha de modificación, y la extensión ya no se repite",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "文件结果右侧显示大小与修改日期",
          en: "File rows show their size and the date they changed",
          ja: "ファイル行の右側にサイズと更新日が出ます",
          es: "Las filas de archivos muestran su tamaño y la fecha de cambio",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "悬停结果行可看精确字节数与时间",
          en: "Hovering a row gives the exact byte count and timestamp",
          ja: "行にホバーすると正確なバイト数と日時が出ます",
          es: "Al pasar el cursor se ven los bytes exactos y la hora",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "结果行不再重复印一遍文件扩展名",
          en: "Rows no longer repeat the file extension already in the name",
          ja: "ファイル名に入っている拡張子を重ねて表示しません",
          es: "Las filas ya no repiten la extensión que ya está en el nombre",
        },
      },
    ],
  },
  {
    version: "1.6.9",
    date: "2026-12-23",
    title: {
      zh: "底栏给出真实命中数与耗时，应用面板标出翻屏键位",
      en: "The footer reports real match counts and timing, and the app panel names its paging keys",
      ja: "フッターに実際の件数と所要時間が出て、アプリ一覧はページ移動キーを示します",
      es: "El pie muestra recuentos y tiempos reales, y el panel de apps indica sus teclas de página",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "底栏显示命中的总条数与这次搜索的耗时",
          en: "The footer shows the total matched count and how long the search took",
          ja: "フッターに総件数と検索にかかった時間が出ます",
          es: "El pie muestra el total de coincidencias y lo que tardó la búsqueda",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "窄窗口下底栏不再藏掉回车打开与定位的提示",
          en: "A narrow window no longer drops the open and reveal hints from the footer",
          ja: "狭い窓でも開く・場所を開くヒントが消えません",
          es: "Una ventana estrecha ya no oculta las pistas de abrir y ubicar",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "全部应用面板标出翻屏与跳首尾的按键",
          en: "The app panel names the keys that page and jump to either end",
          ja: "アプリ一覧に、ページ移動と先頭・末尾へのキーを示します",
          es: "El panel de apps indica las teclas de página y de salto a los extremos",
        },
      },
    ],
  },
  {
    version: "1.6.8",
    date: "2026-12-23",
    title: {
      zh: "全部应用可以翻屏和跳首尾，选中行不再被分段标题压住",
      en: "The app browser pages and jumps to either end, and the selection no longer hides under a section label",
      ja: "アプリ一覧はページ移動と先頭・末尾への移動ができ、選択行が区分ラベルの下に隠れません",
      es: "El explorador se pagina y salta a los extremos, y la selección ya no queda bajo la etiqueta de sección",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "全部应用里 PageUp/PageDown 翻一屏，Home/End 跳到首尾",
          en: "PageUp and PageDown move a screenful, Home and End jump to either end",
          ja: "PageUp/PageDown で一画面、Home/End で先頭と末尾へ移動します",
          es: "PageUp y PageDown avanzan una pantalla; Inicio y Fin van a los extremos",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "全部应用里上下键移动选中项时，列表跟着滚动",
          en: "Arrow keys in the app browser scroll the list along with the selection",
          ja: "アプリ一覧で上下キーを押すと、一覧も選択に合わせてスクロールします",
          es: "Las flechas en el explorador desplazan la lista junto con la selección",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "选中行停在列表顶部时，不再被吸顶的分段标题遮住",
          en: "A row stopped at the top of the list no longer hides under the sticky label",
          ja: "一覧の先頭に止まった行が、貼り付いた区分ラベルの下に隠れません",
          es: "Una fila detenida arriba ya no se oculta bajo la etiqueta fijada",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "分段标题改为盖在列表行上方，行不会画在标题上",
          en: "The sticky label now paints above the rows instead of under them",
          ja: "貼り付いた区分ラベルは行の上に描かれます",
          es: "La etiqueta fijada se dibuja sobre las filas, no debajo",
        },
      },
    ],
  },
  {
    version: "1.6.7",
    date: "2026-12-23",
    title: {
      zh: "分段标题滚动时吸顶，列表滚动条改细",
      en: "Section labels stay put while the list scrolls, and the scrollbar gets thinner",
      ja: "区分ラベルはスクロール中も残り、スクロールバーは細くなります",
      es: "Las etiquetas de sección se quedan al desplazar y la barra se vuelve más fina",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "分段小标签在滚动时吸顶，滚到哪一节都看得到标题",
          en: "Section labels stick to the top, so the current section is always named",
          ja: "区分ラベルは上に貼り付き、どの区分を見ているか分かります",
          es: "Las etiquetas se fijan arriba, así siempre se sabe en qué sección se está",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "吸顶标签用表面实色，行不会从标签后面透出来",
          en: "The stuck label is opaque, so rows never show through it",
          ja: "貼り付いたラベルは不透明で、行が透けて見えません",
          es: "La etiqueta fijada es opaca, así las filas no se transparentan",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "列表滚动条改细窄、去轨道，拇指浮在卡片上",
          en: "The list scrollbar is thinner and loses its trough",
          ja: "一覧のスクロールバーは細くなり、溝がなくなります",
          es: "La barra de la lista es más fina y pierde su canal",
        },
      },
    ],
  },
  {
    version: "1.6.6",
    date: "2026-12-23",
    title: {
      zh: "空态与全部应用统一成分段小标签，最近打开不再显示开始菜单路径",
      en: "The empty screen and the app browser share one section label, and recent programs stop printing a Start Menu path",
      ja: "空の画面とアプリ一覧が同じ区分ラベルを使い、最近使ったアプリはスタートメニューのパスを出しません",
      es: "La pantalla vacía y el explorador comparten la misma etiqueta de sección, y los programas recientes dejan de mostrar una ruta del menú Inicio",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "空态的分组标题不再铺整条底色，与字母分段用同一枚标签",
          en: "Section titles on the empty screen drop the full-width tint and use the same label as the letter sections",
          ja: "空の画面の区分見出しは背景の帯をやめ、頭文字の区分と同じラベルになります",
          es: "Los títulos de sección de la pantalla vacía pierden la banda y usan la misma etiqueta que las secciones por letra",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "最近打开的程序显示所属程序组，而不是开始菜单容器路径",
          en: "A recent program shows its program folder instead of the Start Menu container path",
          ja: "最近使ったアプリはスタートメニューの入り口パスではなく、所属フォルダーを表示します",
          es: "Un programa reciente muestra su carpeta de programa en lugar de la ruta contenedora del menú Inicio",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "纯字母的程序组名不再被镜像显示",
          en: "A program folder made of plain words is no longer mirrored",
          ja: "英字だけのフォルダー名が左右反転して表示されなくなりました",
          es: "Una carpeta de programa con solo letras ya no se muestra reflejada",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "「全部应用」一行改用列表图标",
          en: "The 全部应用 row takes the browser's own grid icon",
          ja: "「すべてのアプリ」の行は一覧のアイコンを使います",
          es: "La fila de todas las aplicaciones usa el icono del explorador",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "筛选应用时底栏不再与标题栏重复计数",
          en: "Filtering apps no longer prints the count twice",
          ja: "アプリの絞り込み中、下部に件数が二重に出なくなりました",
          es: "Al filtrar aplicaciones el recuento ya no aparece dos veces",
        },
      },
    ],
  },
  {
    version: "1.6.5",
    date: "2026-12-23",
    title: {
      zh: "全部应用顶端有了自己的标题栏，最近用过的程序排到最前",
      en: "The app browser gets a real title bar, and recently opened programs lead",
      ja: "アプリ一覧の上部がタイトルバーになり、最近使ったアプリが先頭に",
      es: "El explorador de aplicaciones estrena barra de título y los usados recientemente van primero",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "顶端改成标题栏，不再和下面的字母分段叠成两条灰带",
          en: "A title bar replaces the label strip that doubled up with the first section head",
          ja: "上部はタイトルバーになり、見出しの帯が二重に重ならなくなりました",
          es: "Una barra de título sustituye la franja que se duplicaba con el primer encabezado",
        },
      },
      {
        kind: "new",
        text: {
          zh: "从启动器打开过的程序排在字母分段之前",
          en: "Programs opened from the launcher sit above the letter sections",
          ja: "ランチャーから開いたアプリは頭文字の区分より上に並びます",
          es: "Los programas abiertos desde el lanzador van antes de las secciones por letra",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "筛选时名称以关键词开头的排在只包含关键词的前面",
          en: "Filtering puts names that start with the query above ones that merely contain it",
          ja: "絞り込みでは、入力で始まる名前が含むだけの名前より先に並びます",
          es: "Al filtrar, los nombres que empiezan por el texto van antes que los que solo lo contienen",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "字母分段不再铺底色，只留小标签",
          en: "Letter sections drop the tinted band and keep only the label",
          ja: "頭文字の区分は背景色をやめ、ラベルだけになりました",
          es: "Las secciones por letra pierden la banda de color y conservan la etiqueta",
        },
      },
    ],
  },
  {
    version: "1.6.4",
    date: "2026-12-23",
    title: {
      zh: "空态分成最近与常用两段，应用有了浏览入口",
      en: "The empty screen is split into recent and frequent, and apps get a browser",
      ja: "空の画面を「最近」「よく使う」に分け、アプリ一覧も追加",
      es: "La pantalla vacía se divide en recientes y frecuentes, y las aplicaciones tienen explorador",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "空态先列最近打开的文件，再列常用与命令",
          en: "The empty screen lists recently opened files before frequent rows and commands",
          ja: "空の画面は最近開いたファイル、よく使う項目、コマンドの順に並びます",
          es: "La pantalla vacía lista primero los archivos recientes",
        },
      },
      {
        kind: "new",
        text: {
          zh: "新增全部应用入口，按首字母浏览已安装的应用",
          en: "A new All apps entry browses installed apps by first letter",
          ja: "「すべてのアプリ」から頭文字ごとにアプリを辿れます",
          es: "Nueva entrada Todas las aplicaciones, ordenada por inicial",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "最近打开去重并保留 12 条，重新打开即置顶",
          en: "Recents de-duplicate, keep 12 entries, and move a reopened file to the top",
          ja: "最近使った項目は重複を除いて 12 件まで保持し、開き直すと先頭へ",
          es: "Los recientes no se repiten, guardan 12 y suben al abrirse de nuevo",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "面板类命令不再顺手把窗口一起关掉",
          en: "A command that opens a panel no longer closes the window with it",
          ja: "パネルを開くコマンドでウィンドウが閉じなくなりました",
          es: "Un comando que abre un panel ya no cierra la ventana",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "索引还没读完时，常用一段不再空着",
          en: "Frequent rows no longer vanish while the index is still loading",
          ja: "索引の読み込み中でも「よく使う」が空になりません",
          es: "Los frecuentes ya no desaparecen mientras carga el índice",
        },
      },
    ],
  },
  {
    version: "1.6.3",
    date: "2026-12-23",
    title: {
      zh: "结果行的路径从左边省略，文件名留在原地",
      en: "Result paths now clip at the head, keeping the file name",
      ja: "結果のパスは左側を省略し、ファイル名を残します",
      es: "Las rutas de resultado recortan por delante y conservan el nombre",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "启动器的路径副行从左侧省略，文件名不再被切掉",
          en: "The path line in the launcher clips on the left, so the file name survives",
          ja: "ランチャーのパス行は左側を省略し、ファイル名が残ります",
          es: "La línea de ruta recorta por delante y conserva el nombre del archivo",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "结果行的名称与路径补上悬停提示，窄窗口可读全",
          en: "Result rows reveal the full name and path on hover",
          ja: "結果行の名前とパスにホバーで全体を表示するようにしました",
          es: "Las filas de resultado muestran nombre y ruta completos al pasar el cursor",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "应用列表在数据源头即按系统语言排序，中文按拼音",
          en: "Apps are sorted by the system language at the source, Chinese by pinyin",
          ja: "アプリ一覧は取得時点でシステム言語順、中国語はピンイン順に",
          es: "Las aplicaciones llegan ya ordenadas por el idioma del sistema",
        },
      },
    ],
  },
  {
    version: "1.6.2",
    date: "2026-12-23",
    title: {
      zh: "应用页长出筛选框，列表按语言归位",
      en: "The apps page gains a filter, and the grid follows the system language",
      ja: "アプリページに絞り込み、一覧は言語順に",
      es: "La página de aplicaciones estrena filtro y orden por idioma",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "应用页新增筛选框，键入名称即可收窄磁贴",
          en: "A filter box on the apps page narrows the grid while typing",
          ja: "アプリページに絞り込み欄を追加し、入力で一覧を絞れます",
          es: "Un cuadro de filtro reduce la rejilla al escribir",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "应用列表按系统语言排序，中文按拼音归位",
          en: "Apps are ordered by the system language, Chinese by pinyin",
          ja: "アプリ一覧をシステム言語順に並べ、中国語はピンイン順に",
          es: "Las aplicaciones se ordenan por el idioma del sistema",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "被截断的副行补上悬停提示，长地址可读全",
          en: "Truncated secondary lines reveal their full value on hover",
          ja: "省略された副行にホバーで全体を表示するようにしました",
          es: "Las líneas truncadas muestran su valor completo al pasar el cursor",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "筛选无结果时提示占满整行，不再挤成小格",
          en: "The no-match note spans the whole grid instead of one small cell",
          ja: "一致なしの案内が一行全体に広がるようにしました",
          es: "El aviso de sin coincidencias ocupa toda la rejilla",
        },
      },
    ],
  },
  {
    version: "1.6.1",
    date: "2026-12-23",
    title: {
      zh: "设置页的四笔修补：条数、色标、标记、留白",
      en: "Four fixes across settings: counts, tags, markers, spacing",
      ja: "設定の四修正：件数、色分け、表示、余白",
      es: "Cuatro arreglos en ajustes: cifras, etiquetas, marcas, espacio",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "索引页刚打开时不再显示已收录 0 项，改为等真实条数",
          en: "The index page no longer reports zero entries right after opening",
          ja: "索引ページを開いた直後に「0 件」と出なくなりました",
          es: "La página de índice ya no muestra cero entradas al abrirse",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "对话框兼容页的「部分」改用琥珀色，与「支持」区分开",
          en: "Partial support in the dialog page gets its own amber tag",
          ja: "ダイアログ対応の「一部」を琥珀色に分けました",
          es: "La compatibilidad parcial usa ahora una etiqueta ámbar propia",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "运行状态页的「上次对账」没有记录时标出「未对账」",
          en: "Runtime status marks the last reconcile as pending when there is no record",
          ja: "実行状態の「前回の照合」に記録がないときは未実施と表示します",
          es: "El estado marca la última conciliación como pendiente si no hay registro",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "侧栏分组标题的上间距大于下间距，不再读成上一项的注释",
          en: "Sidebar group headings sit closer to their own rows than to the group above",
          ja: "サイドバーの見出しは上の余白を広げ、前の項目の注釈に見えないようにしました",
          es: "Los títulos del panel quedan más cerca de sus filas que del grupo anterior",
        },
      },
    ],
  },
  {
    version: "1.6.0",
    date: "2026-12-20",
    title: {
      zh: "三件事：对话框清单、增量对账、运行状态",
      en: "Three things: dialog coverage, incremental reconcile, runtime status",
      ja: "三つ：ダイアログ対応、差分照合、実行状態",
      es: "Tres cosas: diálogos, conciliación incremental y estado",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "设置里新开「对话框兼容」页，列出会弹选文件框的六类应用",
          en: "A new Dialog compatibility page lists the six families of file pickers",
          ja: "設定に「ダイアログ対応」を追加。ファイル選択ダイアログを出す六つの系統を一覧",
          es: "Nueva página Compatibilidad de diálogos: las seis familias de selectores de archivos",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "开机后按目录改动增量对账索引，不再全盘重扫一遍",
          en: "Startup reconciling re-reads only the directories that changed, not the whole disk",
          ja: "起動後は変更のあったフォルダーだけを照合し、全ディスクを走査しません",
          es: "Al arrancar solo se releen las carpetas que cambiaron, no todo el disco",
        },
      },
      {
        kind: "new",
        text: {
          zh: "设置里新开「运行状态」页，索引健康与开机启动一处看全",
          en: "A new Runtime status page shows index health and sign-in facts in one place",
          ja: "設定に「実行状態」を追加。索引の健全性とサインイン起動を一画面に",
          es: "Nueva página Estado de ejecución: salud del índice e inicio con Windows juntos",
        },
      },
    ],
  },
  {
    version: "1.5.20",
    date: "2026-12-19",
    title: {
      zh: "开机启动能不能用，现在可以自己查",
      en: "Sign-in startup can be checked on the spot",
      ja: "サインイン時の起動をその場で確認できるように",
      es: "El arranque al iniciar sesión ya se puede comprobar",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "命令行多一个检查项，读完注册表直接给结论，不打开界面",
          en: "A command-line check that reads the registry and prints a verdict, no window",
          ja: "コマンドラインから確認でき、ウィンドウは開かずに結論だけ出します",
          es: "Una comprobación desde la línea de comandos que lee el registro y da un veredicto",
        },
      },
      {
        kind: "new",
        text: {
          zh: "会算出这条路径被空格截断后指向谁，以及那个对象现在存在不存在",
          en: "It works out what an unquoted path would be cut down to, and whether that exists",
          ja: "引用符なしのパスがどこで切られ、その先が実在するかを判定します",
          es: "Calcula a qué se reduciría una ruta sin comillas y si ese objeto existe",
        },
      },
      {
        kind: "new",
        text: {
          zh: "还会对照本次开机时间，回答这次登录到底起没起来",
          en: "It also compares against this boot, so it can say whether this sign-in started it",
          ja: "今回の起動時刻と比べて、このサインインで起動したかを答えます",
          es: "También lo compara con este arranque para decir si esta sesión lo inició",
        },
      },
    ],
  },  {
    version: "1.5.19",
    date: "2026-12-19",
    title: {
      zh: "开机自启的登记值改成带引号的标准写法",
      en: "The sign-in entry is rewritten in the quoted form",
      ja: "サインインの登録値を引用符付きの正しい形に書き換え",
      es: "La entrada de inicio de sesión se reescribe entre comillas",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "自启登记项改为带引号的完整路径，旧的无引号写法会被改回一次",
          en: "The sign-in entry holds the quoted full path; a legacy unquoted value is rewritten once",
          ja: "サインインの登録を引用符付きの完全パスに統一。旧い引用符なしの値は一度だけ書き換えます",
          es: "La entrada de inicio lleva la ruta completa entre comillas; un valor antiguo sin comillas se reescribe una vez",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "改写后按字节比对，值一致就不再动它，不会每次开机重写",
          en: "After that rewrite the value matches byte for byte, so later boots leave it alone",
          ja: "書き換え後はバイト単位で一致するため、以降の起動では触りません",
          es: "Tras esa reescritura el valor coincide byte a byte y los siguientes arranques no lo tocan",
        },
      },
    ],
  },  {
    version: "1.5.18",
    date: "2026-12-19",
    title: {
      zh: "命令行成为正式接口：设置窗口可以不开托盘就打开",
      en: "A real command line: settings without the tray icon",
      ja: "コマンドラインを正式な入り口に:トレイなしで設定を開く",
      es: "Una línea de comandos de verdad: ajustes sin el icono de la bandeja",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "设置窗口可以不开托盘直达：命令行加一个参数就能打开",
          en: "Settings can be opened from the command line, without going through the tray icon",
          ja: "コマンドラインからトレイを経由せず設定ウィンドウを開けます",
          es: "Los ajustes se pueden abrir desde la línea de comandos sin pasar por la bandeja",
        },
      },
      {
        kind: "new",
        text: {
          zh: "命令行能直接查用法与版本号，不必打开设置页",
          en: "The command line prints the usage and the installed version, no settings page needed",
          ja: "コマンドラインで使い方とバージョンを確認できます。設定画面を開く必要はありません",
          es: "La línea de comandos muestra el uso y la versión instalada, sin abrir los ajustes",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "说明与版本号能写进控制台；双击运行时改为弹窗，不会一闪而过",
          en: "Help output reaches the console; from the desktop it shows in a message box instead",
          ja: "説明はコンソールに出力。デスクトップから起動したときはメッセージボックスで表示します",
          es: "La ayuda llega a la consola; desde el escritorio aparece en un cuadro de diálogo",
        },
      },
    ],
  },
  {
    version: "1.5.17",
    date: "2026-12-19",
    title: {
      zh: "把自检报告剩下的 11 条全部落掉",
      en: "The rest of the audit report, all 11 items",
      ja: "自検レポートの残り 11 件をすべて対応",
      es: "Los 11 puntos que quedaban del informe de revisión",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "侧栏矮窗收紧行高，整栏不再滚动；切页只把当前项滚进视野",
          en: "The settings rail stops scrolling in short windows; the active row is scrolled only when out of view",
          ja: "低いウィンドウでは設定サイドバーの行間を詰めてスクロールをなくし、見えないときだけ現在行を表示します",
          es: "La barra de ajustes deja de desplazarse en ventanas bajas; la fila activa solo se desplaza si no se ve",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "应用名改两行显示，悬停可看全名与路径",
          en: "App names take two lines, with the full name and path on hover",
          ja: "アプリ名は 2 行表示にし、ホバーでフルネームとパスを表示します",
          es: "Los nombres de las aplicaciones ocupan dos líneas y muestran nombre y ruta al pasar el cursor",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "空态居中，三个筛选示例排成一行",
          en: "The empty state is centred and its three filter examples sit on one line",
          ja: "空状態を中央に寄せ、3 つのフィルタ例を 1 行に並べました",
          es: "El estado vacío queda centrado y sus tres ejemplos de filtro van en una línea",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "菜单顶部的路径改首尾保留，悬停可看完整路径",
          en: "The path in the menu header keeps both ends; the full path is on hover",
          ja: "メニュー上部のパスは両端を残す省略にし、ホバーで全体を表示します",
          es: "La ruta de la cabecera del menú conserva ambos extremos y el texto completo aparece al pasar el cursor",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "索引与实用工具两处文案、位置改回与界面一致；日期格式与标签字号一并统一",
          en: "Two notes in Index and Utilities now match what the page actually does; plus one date format and one label scale",
          ja: "索引とユーティリティの説明文と位置を画面に合わせ、日付書式とラベルの文字サイズも統一しました",
          es: "Dos notas de Índice y Utilidades vuelven a coincidir con la interfaz; también se unifican el formato de fecha y la escala de etiquetas",
        },
      },
    ],
  },
  {
    version: "1.5.16",
    date: "2026-12-19",
    title: {
      zh: "键盘不再只活在搜索框里",
      en: "The keyboard no longer lives inside the search box",
      ja: "キーボードが検索ボックスの中だけの存在ではなくなりました",
      es: "El teclado ya no vive solo dentro del cuadro de búsqueda",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "右键菜单和确认框里的 Esc、↑↓、↵ 重新生效；关掉浮层后光标回到搜索框",
          en: "Esc, the arrows and Enter work again in the action menu and the confirm sheet, and the caret returns to the search box",
          ja: "右クリックメニューと確認ダイアログで Esc・↑↓・↵ が再び効き、閉じるとカーソルは検索ボックスへ戻ります",
          es: "Esc, las flechas y Enter vuelven a funcionar en el menú y en la confirmación, y el cursor regresa al buscador",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "键盘可用：设置侧栏能 Tab 进入，↑↓ 或 Home/End 切页",
          en: "The settings rail is keyboard reachable: Tab in, arrows or Home/End to switch pages",
          ja: "設定サイドバーにキーボードで入れます。Tab で入り、↑↓ や Home/End でページを切り替えます",
          es: "La barra de ajustes se alcanza con el teclado: Tab para entrar, flechas o Inicio/Fin para cambiar de página",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "浮层遮罩真正变暗：浅色主题下不再是一层白雾，底层内容不再一清二楚",
          en: "The scrim behind sheets is actually dark now: no more white fog in the light theme, and what is underneath no longer stays readable",
          ja: "シート背面のスクリムが本当に暗くなりました。ライトテーマでも白い霧にならず、下の内容も読めなくなりました",
          es: "El velo de los paneles se oscurece de verdad: en tema claro ya no es niebla blanca y lo de debajo deja de leerse",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "窄窗口下设置侧栏收成 56px 图标栏（四种皮肤一致），不再把正文挤没",
          en: "At narrow widths the settings rail collapses to a 56px icon column in all four styles, no longer squeezing the page away",
          ja: "狭いウィンドウでは設定サイドバーが 56px のアイコン列（4 スキン共通）に畳まれ、本文を押し潰しません",
          es: "En ventanas estrechas la barra de ajustes se reduce a una columna de iconos de 56px en los cuatro estilos y deja de aplastar el contenido",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "标题栏、系统名与剪贴板快捷键三处文案改回正确写法",
          en: "Three wrong strings in the title bar, the OS name and the clipboard shortcut are fixed",
          ja: "タイトルバー・OS 名・クリップボードのショートカットの 3 か所の文言を正しい表記に直しました",
          es: "Tres textos incorrectos en la barra de título, el nombre del sistema y el atajo del portapapeles quedan corregidos",
        },
      },
    ],
  },
  {
    version: "1.5.15",
    date: "2026-12-17",
    title: {
      zh: "开机启动按系统真实状态对账",
      en: "Launch at sign-in is reconciled against what the system really has",
      ja: "サインイン時の起動設定を OS の実際の状態と突き合わせます",
      es: "El arranque al iniciar sesión se contrasta con lo que el sistema tiene de verdad",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "勾了开机启动却没启动时，按注册表真实状态自动修复",
          en: "When the sign-in launch stops working, the entry is repaired from the real registry state",
          ja: "サインイン時の起動が効かないとき、レジストリの実際の状態から自動で修復します",
          es: "Si el arranque al iniciar sesión deja de funcionar, la entrada se repara según el estado real del registro",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "便携版不再把开机启动项改指向临时目录",
          en: "A portable copy no longer repoints the sign-in entry at a temporary folder",
          ja: "ポータブル版がサインイン時の起動先を一時フォルダーへ書き換えることはなくなりました",
          es: "Una copia portátil ya no redirige la entrada de inicio de sesión a una carpeta temporal",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "每次启动记下自启条目的原值与真正做了什么",
          en: "Every launch records the raw sign-in entry and what was actually done to it",
          ja: "起動のたびに、サインイン項目の元の値と実際に行った内容を記録します",
          es: "Cada arranque anota el valor original de la entrada y lo que realmente se hizo con ella",
        },
      },
    ],
  },
  {
    version: "1.5.14",
    date: "2026-12-17",
    title: {
      zh: "选文件夹的对话框也能唤出快速切换",
      en: "Folder-picking dialogs can summon quick switch too",
      ja: "フォルダー選択ダイアログでもクイック切替を呼び出せます",
      es: "Los diálogos para elegir carpeta también abren el cambio rápido",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "「浏览文件夹」对话框（Adobe 提取等）现在能唤出快速切换",
          en: "The Browse For Folder dialog (Adobe export and others) now summons quick switch",
          ja: "「フォルダーの参照」ダイアログ（Adobe の書き出しなど）でもクイック切替を呼び出せます",
          es: "El diálogo Examinar carpeta (exportación de Adobe y otros) ya abre el cambio rápido",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "选中文件夹后直接写进路径栏，回车确认即可",
          en: "A chosen folder is written straight into the path field, ready to confirm",
          ja: "選んだフォルダーはパス欄に直接入り、そのまま確定できます",
          es: "La carpeta elegida se escribe directamente en el campo de ruta, lista para confirmar",
        },
      },
    ],
  },
  {
    version: "1.5.13",
    date: "2026-12-16",
    title: {
      zh: "白带与标题残影一并清掉，快速切换记住刚打开的目录",
      en: "The white band and the stray caption are gone, and quick switch remembers the folder just opened",
      ja: "白い帯とタイトルの残像を解消し、クイック切替は開いたばかりのフォルダーを覚えます",
      es: "La franja blanca y el resto del título desaparecen, y el cambio rápido recuerda la carpeta recién abierta",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "卡片外那条白带不再出现，标题栏也画不出来了",
          en: "The white band around the card is gone, and no title bar can be drawn",
          ja: "カード外の白い帯は現れず、タイトルバーも描かれません",
          es: "La franja blanca alrededor de la tarjeta desaparece y no se puede dibujar un título",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "点托盘图标能正常打开设置窗口，不再没反应",
          en: "Clicking the tray icon opens the settings window again instead of doing nothing",
          ja: "トレイアイコンから設定画面が再び開き、無反応になくなりました",
          es: "El icono de la bandeja vuelve a abrir Ajustes en lugar de quedarse sin respuesta",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "快速切换的目录列表包含刚在资源管理器里进入的目录",
          en: "The quick-switch list now includes a folder just opened in Explorer",
          ja: "クイック切替の一覧に、エクスプローラーで開いたばかりのフォルダーが並びます",
          es: "La lista del cambio rápido incluye la carpeta recién abierta en el Explorador",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "从别的目录切回对话框时，目录会自动跳到位",
          en: "Coming back to a dialog from another folder jumps to that folder again",
          ja: "別のフォルダーからダイアログに戻ると、そのフォルダーへ自動で移動します",
          es: "Al volver a un diálogo desde otra carpeta, salta a esa carpeta de nuevo",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "面板不再持续闪烁：去掉了反复重排窗口边框的定时动作",
          en: "The panel stops flickering: a timer that kept re-laying the window frame is gone",
          ja: "パネルのちらつきが止みました。枠を組み直し続けるタイマーを取り除いています",
          es: "El panel deja de parpadear: se eliminó un temporizador que rehacía el marco sin parar",
        },
      },
    ],
  },
  {
    version: "1.5.12",
    date: "2026-12-15",
    title: {
      zh: "卡片外那圈透明框、设置窗口多出的边框，一起清掉了",
      en: "The translucent band around the card and the stray border on the settings window are both gone",
      ja: "カードの外に出ていた半透明の帯と、設定ウィンドウの余分な枠をまとめて解消しました",
      es: "La banda translúcida alrededor de la tarjeta y el borde sobrante de la ventana de ajustes ya no están",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "启动器卡片外那圈半透明边：窗口改回方窗，只留卡片自己的投影",
          en: "The translucent band around the launcher card: the window is square again, so only the card's own shadow is left",
          ja: "ランチャーのカード外に出ていた半透明の帯：ウィンドウを再び角型にし、カード自身の影だけが残ります",
          es: "La banda translúcida alrededor de la tarjeta del lanzador: la ventana vuelve a ser recta y solo queda la sombra de la tarjeta",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "设置窗口的 1px 边框与四角光晕：此前从未清过，现在去掉了",
          en: "The 1px border and the corner halos on the settings window: they had never been cleaned, and now they are gone",
          ja: "設定ウィンドウの 1px の枠と四隅の光：これまで一度も消していませんでしたが、解消しました",
          es: "El borde de 1px y los halos de las esquinas de la ventana de ajustes: nunca se habían limpiado y ahora ya no están",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "两个窗口的轮廓改走同一套规则，每次显示后再清一次，不再回弹",
          en: "Both windows now take their frame from one rule and re-apply it after every show, so nothing bounces back",
          ja: "2 つのウィンドウの輪郭を同じ規則にまとめ、表示のたびに適用するので戻りません",
          es: "Ambas ventanas usan una sola regla de contorno que se reaplica tras mostrarse, así que nada vuelve",
        },
      },
    ],
  },
  {
    version: "1.5.11",
    date: "2026-12-15",
    title: {
      zh: "点对话框、拖动、按热键，快速切换框都不再消失",
      en: "Clicking the dialog, dragging it or pressing the hotkey no longer makes the box vanish",
      ja: "ダイアログのクリック、ドラッグ、ホットキーでも枠が消えなくなりました",
      es: "Hacer clic en el diálogo, arrastrarlo o pulsar la tecla rápida ya no hace desaparecer la caja",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "闪烁真因：别的窗口抢到前台时置顶被撤，半秒后才钉回",
          en: "The real cause of the flicker: another window taking the foreground dropped the box from the topmost band until the half-second re-pin",
          ja: "ちらつきの真因：他のウィンドウが前面に出ると最上位固定が外れ、0.5 秒後の再固定まで沈んでいました",
          es: "Causa real del parpadeo: al pasar otra ventana al frente la caja perdía la fijación superior hasta el siguiente reanclaje",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "热键不再关掉框：抬到最前、光标回输入框、内容保留",
          en: "The hotkey no longer closes the box: it is raised, the caret returns to the input, and typed text is kept",
          ja: "ホットキーで枠が閉じなくなりました。最前面に上げ、カーソルを入力欄に戻し、入力内容は保持します",
          es: "La tecla rápida ya no cierra la caja: se eleva, el cursor vuelve al campo y lo escrito se conserva",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "对话框上多出的那圈 1px 边框与直角已去掉",
          en: "The extra 1px frame on the dialog, and the square corner it produced, are gone",
          ja: "ダイアログに余分に出ていた 1px の枠と、それに伴う直角を解消しました",
          es: "El marco de 1px que sobraba en el diálogo y su esquina recta ya no están",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "从资源管理器切回对话框，目录又自动跳转了",
          en: "Auto-jump works again when returning from Explorer: the window search stopped at 64 entries and never reached the target",
          ja: "エクスプローラーから戻るとフォルダ移動が再び働きます。検索が 64 件で打ち切られ、対象に届いていませんでした",
          es: "El salto automático vuelve al regresar del Explorador: la búsqueda se cortaba en 64 ventanas y no llegaba al objetivo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "让位后回来不再抢焦点，输入内容保留",
          en: "Coming back after stepping aside no longer steals focus, and the input is preserved",
          ja: "退避から戻るときにフォーカスを奪わず、入力内容を保ちます",
          es: "Al volver tras apartarse ya no se roba el foco y se conserva lo escrito",
        },
      },
    ],
  },
  {
    version: "1.5.10",
    date: "2026-12-15",
    title: {
      zh: "快速切换框不再每半秒重算一次边框，圆角外的直角随之消失",
      en: "The box no longer recomputes its frame twice a second, so the square corner outside the rounding is gone",
      ja: "枠を毎秒二回計算し直すのをやめ、角丸の外に出ていた直角も消えました",
      es: "La caja deja de recalcular su marco dos veces por segundo y desaparece la esquina recta exterior",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "框不再每半秒重设一次窗口属性，边框与直角不再反复闪现",
          en: "The box no longer rewrites its window attributes every half second, so the frame and square corner stop flashing",
          ja: "0.5 秒ごとのウィンドウ属性の書き直しをやめ、枠と直角がちらつかなくなりました",
          es: "La caja deja de reescribir sus atributos cada medio segundo, así el marco y la esquina recta dejan de parpadear",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "四角改由系统按卡片半径裁切，圆角外的直角与对话框上多出的边框一起消失",
          en: "The system now clips the four corners at the card's own radius, so the square outside the rounding and the stray dialog border are both gone",
          ja: "四隅をカードの半径でシステムに切り取らせ、角丸の外の直角とダイアログ上の余分な枠線が消えました",
          es: "El sistema recorta las cuatro esquinas con el radio de la tarjeta, así desaparecen la esquina recta y el borde sobrante del diálogo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "边框清理只在样式真的变脏时执行一次，平时完全不触碰窗口",
          en: "Frame cleanup runs once, only when the style actually went dirty; an idle box is never touched",
          ja: "枠の整理はスタイルが実際に汚れたときだけ一度実行し、待機中はウィンドウに触れません",
          es: "La limpieza del marco se ejecuta una sola vez cuando el estilo se ensucia; en reposo no se toca la ventana",
        },
      },
    ],
  },
  {
    version: "1.5.9",
    date: "2026-12-15",
    title: {
      zh: "快速切换框钉在最上层，点标题栏、拖动、点画布外都不再消失",
      en: "The box is pinned above everything, so it survives a title-bar click, a drag, a canvas click",
      ja: "ボックスを最上位に固定し、タイトルバーのクリック、ドラッグ、キャンバスのクリックでも消えません",
      es: "La caja queda fijada arriba, así sobrevive al clic en la barra de título, al arrastre y al clic en el lienzo",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "框钉进最上层：点标题栏、拖动对话框、点画布外都不再整块消失",
          en: "Pinned in the topmost band: a title-bar click, a drag or a canvas click no longer wipes the box out",
          ja: "最上位に固定し、タイトルバーのクリック、ドラッグ、キャンバスのクリックでも消えなくなりました",
          es: "Fijada en la banda superior: el clic en la barra de título, el arrastre o el clic en el lienzo ya no la borran",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "去掉圆角外露出的直角，以及对话框上多出来的那条边框",
          en: "The square corner outside the rounded one and the stray border on the dialog are gone",
          ja: "角丸の外に出ていた直角と、ダイアログに余分に出ていた枠線を削除しました",
          es: "Se eliminan la esquina recta fuera del redondeo y el borde sobrante del diálogo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "别的应用抢到前台时框自动让位，不再浮在别人窗口上面",
          en: "When another app comes to the front the box steps aside instead of floating over it",
          ja: "他のアプリが前面に出たらボックスは退き、その上に浮かびません",
          es: "Si otra aplicación pasa al frente, la caja se aparta en vez de flotar encima",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "诊断摘要改记被钉回的次数，便于分辨是抢层还是重新显示",
          en: "The periodic summary counts pin-backs, which tells a layer fight apart from a re-show",
          ja: "定期サマリーは固定し直した回数を記録し、階層争いか再表示かを見分けられます",
          es: "El resumen periódico cuenta las fijaciones, lo que distingue una pelea de capas de un re-mostrado",
        },
      },
    ],
  },
  {
    version: "1.5.8",
    date: "2026-12-15",
    title: {
      zh: "快速切换框不再被对话框抢层闪动，热键也不再把它关掉",
      en: "The Quick Switch box stops flickering when a dialog steals the layer",
      ja: "クイック切り替えは階層を奪われてもちらつかず、ホットキーで閉じません",
      es: "La caja de cambio rápido deja de parpadear cuando un diálogo arrebata la capa",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "对话框不断把自身提到最前时，框改为抬到最上层，不再每秒重摆七次",
          en: "When a dialog keeps re-raising itself, the box rises above the fight instead of being re-placed seven times a second",
          ja: "ダイアログが自分を最前面へ上げ続けるときは最上位へ移し、毎秒七回の再配置をやめました",
          es: "Si un diálogo se vuelve a subir sin parar, la caja pasa por encima en vez de recolocarse siete veces por segundo",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "框被别的窗口挡住时按热键，会把对话框一起拉回前面，而不是直接关掉",
          en: "Pressing the hotkey while the box is covered raises the dialog with it instead of closing it",
          ja: "隠れているときのホットキーは、閉じずにダイアログごと前面へ戻します",
          es: "Con la caja tapada, el atajo sube el diálogo con ella en lugar de cerrarla",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "去掉 Windows 11 给无边框窗口画的那圈 1px 描边",
          en: "The 1 px border Windows 11 draws around a frameless window is gone",
          ja: "Windows 11 が枠なしウィンドウに描く 1px の縁を削除しました",
          es: "Se elimina el borde de 1 px que Windows 11 dibuja en ventanas sin marco",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "切到别的应用后，不再追着已经看不见的对话框调整层级",
          en: "A dialog that is already buried is no longer chased in the background",
          ja: "他のアプリに切り替えた後、隠れたダイアログの階層を追い続けません",
          es: "Un diálogo ya enterrado deja de perseguirse en segundo plano",
        },
      },
    ],
  },
  {
    version: "1.5.7",
    date: "2026-12-09",
    title: {
      zh: "底栏不再被窗口裁掉，快速切换框不再闪",
      en: "The footer fits the window and the Quick Switch box stops flickering",
      ja: "フッターが窓に収まり、クイック切り替えのちらつきが止まりました",
      es: "El pie se ajusta a la ventana y el cambio rápido deja de parpadear",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "窗口很窄时底栏不再溢出，齿轮不会被窗口右缘裁掉",
          en: "A narrow window no longer overflows the footer, and the gear stays clear of the right edge",
          ja: "狭い窓でもフッターがあふれず、歯車が右端で切れません",
          es: "Con la ventana estrecha el pie ya no se desborda y el engranaje no queda recortado",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "type:pdf 这类筛选真正只出 PDF，未知值按扩展名处理",
          en: "type:pdf returns PDFs only, and an unknown value falls back to the extension",
          ja: "type:pdf は PDF だけを返し、未知の値は拡張子として扱われます",
          es: "type:pdf devuelve solo PDF, y un valor desconocido se trata como extensión",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "首屏同一个目录不再既出现在收藏条、又出现在常用行",
          en: "The same folder no longer appears both as a favorite and as a frequent row",
          ja: "同じフォルダーがお気に入りと「よく使う」の両方に出なくなりました",
          es: "Una misma carpeta ya no aparece como favorita y como reciente a la vez",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "「清除搜索记录」同时清空首屏常用条目，与提示一致",
          en: "Clearing search history also clears the frequent rows, as the prompt says",
          ja: "検索履歴の消去で「よく使う」項目も消え、案内文と一致します",
          es: "Borrar el historial también borra las filas frecuentes, como indica el aviso",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "快速切换框挂在对话框上方时不再每秒重绘七次",
          en: "The Quick Switch box no longer repaints seven times a second above a dialog",
          ja: "クイック切り替えがダイアログの上で毎秒七回描き直されなくなりました",
          es: "El cambio rápido ya no se repinta siete veces por segundo sobre un diálogo",
        },
      },
    ],
  },
  {
    version: "1.5.6",
    date: "2026-12-09",
    title: {
      zh: "筛选真正生效，重音文件名也能用英文搜到",
      en: "Filters that filter, and accented names reachable in ASCII",
      ja: "フィルターが実際に効き、アクセント付きの名前も ASCII で検索できます",
      es: "Los filtros filtran de verdad y los nombres con acento se buscan en ASCII",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "size:1-5mb 左端没写单位按右端算，只写 size: 也能出结果",
          en: "size:1-5mb borrows the unit from the right end, and a lone size: finds files",
          ja: "size:1-5mb は右側の単位を使い、size: だけでも検索できます",
          es: "size:1-5mb toma la unidad de la derecha, y un size: suelto ya encuentra archivos",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "dm: 单独成查能出结果，也支持 2026-01-01..2026-02-01",
          en: "A lone dm: finds files too, and a range such as 2026-01-01..2026-02-01 works",
          ja: "dm: だけで検索でき、2026-01-01..2026-02-01 の期間指定にも対応しました",
          es: "Un dm: suelto también busca, y acepta rangos como 2026-01-01..2026-02-01",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "in: 后面可以用引号括起带空格的目录，不再被拆成两段",
          en: "in: accepts a quoted folder with spaces instead of splitting it in two",
          ja: "in: の後に引用符で囲めば、空白を含むフォルダーも指定できます",
          es: "in: acepta una carpeta entre comillas aunque tenga espacios",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "关掉模糊搜索后应用与命令也精确匹配；缺失的午夜不再让搜索崩",
          en: "Fuzzy off now reaches apps and commands; a skipped local midnight no longer crashes search",
          ja: "あいまい検索を切るとアプリとコマンドにも効き、存在しない深夜零時でも落ちません",
          es: "Apagar la búsqueda difusa afecta a apps y comandos; una medianoche inexistente ya no la tumba",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "文件名带重音字母时用 cafe 也能搜到，索引会自动重建一次",
          en: "Accented names are found by plain ASCII (café by “cafe”); the index rebuilds once",
          ja: "アクセント付きの名前も ASCII で検索できます（café は cafe）。索引は一度作り直します",
          es: "Los nombres con acento se encuentran en ASCII (café con «cafe»); el índice se reconstruye una vez",
        },
      },
    ],
  },
  {
    version: "1.5.5",
    date: "2026-12-08",
    title: {
      zh: "安装包先核对再安装，接管只发生一次",
      en: "The package is checked before it runs, and handed over only once",
      ja: "パッケージを検証してから実行し、受け渡しは一度だけ",
      es: "El paquete se verifica antes de ejecutarse y se entrega una sola vez",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "下完先算 SHA256、核对字节数，和 Release 不一致就删包报错",
          en: "A finished download is hashed and size-checked against the release; a mismatch is deleted and reported",
          ja: "ダウンロード後に SHA256 とサイズをリリース記録と照合し、不一致なら削除してエラーにします",
          es: "Al terminar se calcula el SHA256 y se compara con el tamaño publicado; si no coincide se borra y se avisa",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "提供不出校验值的版本不再走下载安装，改为打开发布页手动下载",
          en: "A release without a digest is no longer downloaded for install — the release page opens instead",
          ja: "検証値のないバージョンはダウンロードせず、リリースページを開きます",
          es: "Una versión sin digest ya no se descarga para instalar: se abre la página de la versión",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "自动安装一开始，面板只显示「正在安装更新」，不再留可点的安装按钮",
          en: "Once the automatic install starts the panel shows only “Installing update…” — no second install button",
          ja: "自動インストールが始まったら「インストール中」だけを表示し、押せるボタンは残しません",
          es: "Al empezar la instalación automática solo se muestra «Instalando…»: no queda un segundo botón",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "十秒内重复的接管请求直接忽略，不会起第二个安装器去抢同一批文件",
          en: "A repeated hand-over within ten seconds is ignored instead of starting a second installer",
          ja: "10 秒以内の重複した受け渡しは無視し、二つ目のインストーラーを起動しません",
          es: "Una entrega repetida dentro de diez segundos se ignora en lugar de lanzar otro instalador",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "同一时间只跑一个下载；面板折叠或切页回来仍接在原来的进度上",
          en: "One download at a time, and the panel re-attaches to it after being collapsed or switched away",
          ja: "同時に走るダウンロードは一つだけ。折りたたみや画面切り替えから戻っても進捗に再接続します",
          es: "Solo una descarga a la vez, y el panel se reconecta a ella tras plegarse o cambiar de página",
        },
      },
    ],
  },
  {
    version: "1.5.4",
    date: "2026-12-08",
    title: {
      zh: "弹出只画一次，不再重复挂载",
      en: "The box is drawn once, not once per thread",
      ja: "パネルは一度だけ描画され、二重表示されません",
      es: "El panel se dibuja una sola vez, no una vez por hilo",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "等前端就绪再显示，不再靠固定 40 毫秒猜时间",
          en: "The window waits for the frontend to be ready instead of guessing 40 ms",
          ja: "固定 40 ミリ秒の待ちではなく、フロントエンドの準備完了を待って表示します",
          es: "La ventana espera a que el frontend esté listo en lugar de suponer 40 ms",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "同一次弹出只挂载一次，不再被三条路径各画一遍",
          en: "One attach per popup: three threads no longer each draw the box",
          ja: "同じポップアップを三つの経路が別々に描くことがなくなりました",
          es: "Un solo montaje por apertura: tres hilos ya no dibujan el panel cada uno",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "对话框模态或最小化回来时，保留已输入的查询",
          en: "Coming back from a dialog modal or minimise keeps what was already typed",
          ja: "ダイアログのモーダルや最小化から戻っても、入力済みの検索語が残ります",
          es: "Al volver de un modal o de minimizar, se conserva lo ya escrito",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "从启动器回来时面板按自己的尺寸展开，不再画成小盒",
          en: "Returning from the launcher restores the panel's own size instead of a small box",
          ja: "ランチャーから戻るとき、パネルは本来のサイズで開きます",
          es: "Al volver del lanzador, el panel recupera su tamaño y no el de una caja pequeña",
        },
      },
    ],
  },
  {
    version: "1.5.3",
    date: "2026-12-08",
    title: {
      zh: "首次弹出快速切换不再闪",
      en: "Quick Switch stays still the first time it opens",
      ja: "クイックスイッチを最初に開くときのちらつきを解消",
      es: "El cambio rápido ya no parpadea la primera vez que se abre",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "对话框刚打开时，面板不再先半透明再变实",
          en: "The panel no longer fades in from half transparent before settling",
          ja: "ダイアログを開いた直後に、パネルが半透明の状態から現れることがなくなりました",
          es: "El panel ya no aparece primero semitransparente para luego asentarse",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "面板高度一次到位，不再先偏高再回落",
          en: "The panel takes its final height at once instead of growing then shrinking",
          ja: "パネルの高さが最初から正しく決まり、伸びてから縮むことがなくなりました",
          es: "El panel toma su altura definitiva de una vez, sin crecer y encogerse después",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "对话框还在加载时，面板不再隐藏又出现",
          en: "The panel stays put while a dialog is still being drawn",
          ja: "ダイアログの読み込み中に、パネルが消えて再び現れることがなくなりました",
          es: "El panel permanece en su sitio mientras el diálogo termina de dibujarse",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "每次回到对话框，面板少一次多余重排",
          en: "Returning to a dialog no longer triggers an extra relayout",
          ja: "ダイアログに戻るたびに発生していた余分な再配置をなくしました",
          es: "Volver a un diálogo ya no provoca una recolocación adicional",
        },
      },
    ],
  },
  {
    version: "1.5.2",
    date: "2026-12-08",
    title: {
      zh: "空闲几乎不占 CPU，快速切换不再闪烁",
      en: "Idle cost is near zero and Quick Switch no longer flickers",
      ja: "待機中の負荷はほぼゼロ、クイックスイッチのちらつきも解消しました",
      es: "Casi sin consumo en reposo y sin parpadeos en el cambio rápido",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "空闲时 CPU 占用降到 1% 以下，风扇不再一直响",
          en: "While idle the app now uses under 1% of the processor and the fan stays quiet",
          ja: "待機中の CPU 使用率は 1% 未満になり、ファンが回り続けることもなくなりました",
          es: "En reposo el uso de procesador queda por debajo del 1% y el ventilador deja de oírse",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "常驻内存从 1150 MB 降到约 300 MB，开久了也不涨",
          en: "Resident memory drops from 1150 MB to about 300 MB and stays there",
          ja: "常駐メモリは 1150 MB から約 300 MB に減り、長時間使っても増えません",
          es: "La memoria en reposo baja de 1150 MB a unos 300 MB y se mantiene ahí",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "快速切换出现时不再闪一下，第一帧就是完整面板",
          en: "Quick Switch arrives in one frame, with no blank flash before the panel is drawn",
          ja: "クイックスイッチは空白を挟まず、最初の一瞬から完成した状態で表示されます",
          es: "El cambio rápido aparece ya completo, sin un destello en blanco antes del panel",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "文件对话框关闭后，切换面板同时消失，不再留在桌面",
          en: "When the file dialog closes, the panel goes with it instead of floating on the desktop",
          ja: "ファイルダイアログを閉じるとパネルも一緒に消え、デスクトップに残りません",
          es: "Al cerrar el diálogo de archivos, el panel desaparece con él y no queda en el escritorio",
        },
      },
    ],
  },
  {
    version: "1.5.1",
    date: "2026-12-05",
    title: {
      zh: "快速切换与文件对话框始终待在同一层",
      en: "Quick Switch now stays on the same layer as the file dialog",
      ja: "クイックスイッチはファイルダイアログと同じ層に留まります",
      es: "El cambio rápido permanece ahora en la misma capa que el diálogo",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "对话框弹出确认框时，切换面板先让开，确认后再回来",
          en: "When a confirmation opens over the dialog, the panel steps aside and comes back after",
          ja: "ダイアログに確認が重なるとパネルは退き、確認を終えると戻ります",
          es: "Cuando aparece una confirmación sobre el diálogo, el panel se aparta y vuelve al terminar",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "拖动对话框时，切换面板不再慢一拍",
          en: "Dragging the dialog no longer leaves the panel a beat behind",
          ja: "ダイアログをドラッグしても、パネルが遅れて付いてくることはなくなりました",
          es: "Al arrastrar el diálogo, el panel ya no se queda un instante atrás",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "对话框贴到屏幕下沿时，面板改向上展开且不切底栏",
          en: "Near the bottom edge the panel opens above the dialog instead of being clipped",
          ja: "画面下端ではパネルが上へ開き、下端が切れません",
          es: "Cerca del borde inferior, el panel se abre encima del diálogo sin recortes",
        },
      },
    ],
  },
  {
    version: "1.5.0",
    date: "2026-12-05",
    title: {
      zh: "快速切换的行高、圆角与字号改按各自的平台规范",
      en: "Quick Switch now takes its row height, radius and type size from each platform's own kit",
      ja: "クイックスイッチの行の高さ・角丸・文字サイズを各プラットフォームの規範に合わせました",
      es: "El cambio rápido toma ahora la altura de fila, el radio y el tamaño de letra de la guía de cada plataforma",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "结果行高按平台分成 40 / 40 / 56 / 40，四套皮肤不再共用同一尺码",
          en: "Result rows are 40 / 40 / 56 / 40 tall, so the four skins no longer share one measurement",
          ja: "結果行の高さは 40 / 40 / 56 / 40 となり、4 つのスキンが同じ寸法を共有しなくなりました",
          es: "Las filas de resultado miden 40 / 40 / 56 / 40, así que las cuatro pieles ya no comparten una sola medida",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "行圆角改为 4 / 8 / 100 / 0，选中块与列表形状和平台一致",
          en: "Row corners are 4 / 8 / 100 / 0, so the selected block matches the shape the platform uses",
          ja: "行の角丸は 4 / 8 / 100 / 0 となり、選択ブロックの形が各プラットフォームと一致します",
          es: "Las esquinas de fila son 4 / 8 / 100 / 0, de modo que el bloque seleccionado coincide con la forma de cada plataforma",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "目录名字号放大到 14 / 15 / 16 / 14，组头高度随平台调整",
          en: "Folder names are set at 14 / 15 / 16 / 14 and the group header height follows each platform",
          ja: "フォルダー名の文字サイズは 14 / 15 / 16 / 14 になり、見出しの高さも各プラットフォームに合わせて変わります",
          es: "Los nombres de carpeta pasan a 14 / 15 / 16 / 14 y la altura del encabezado de grupo sigue a cada plataforma",
        },
      },
    ],
  },
  {
    version: "1.4.9",
    date: "2026-12-05",
    title: {
      zh: "快速切换：输入法不再被回车带走，长目录列表跟着高亮滚动",
      en: "Quick Switch: the IME keeps its Enter, and long folder lists follow the highlight",
      ja: "クイックスイッチ：IME の Enter を奪わず、長いフォルダー一覧が選択に追従します",
      es: "Cambio rápido: el IME conserva su Enter y las listas largas siguen la selección",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "中文/日文输入法拼写时，回车只确认候选词，不再跳转对话框",
          en: "While a Chinese or Japanese IME is composing, Enter only commits the candidate instead of jumping the dialog, and an IME Backspace no longer climbs a folder",
          ja: "中国語・日本語の IME で変換中、Enter は候補の確定だけを行い、ダイアログは移動しません。IME の Backspace で一つ上の階層に戻ることもなくなりました",
          es: "Con un IME chino o japonés componiendo, Enter solo confirma el candidato en lugar de saltar el diálogo, y el Backspace del IME ya no sube una carpeta",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "最近目录超过可见行数时，列表跟着高亮滚动，组头固定不再滑走",
          en: "When the recent folders outnumber the visible rows the list scrolls with the highlight, and the “Recent folders” caption stays pinned instead of sliding away",
          ja: "最近使ったフォルダーが見えている行数より多いとき、一覧が選択に合わせてスクロールし、「最近使ったフォルダー」の見出しは上部に固定されます",
          es: "Cuando las carpetas recientes superan las filas visibles, la lista se desplaza con la selección y el rótulo «Carpetas recientes» queda fijo en lugar de desaparecer",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "裸名字筛当前目录子文件夹，文件结果补位；Tab 把选中目录补进输入框",
          en: "A bare name filters the folders of the current directory, with file results filling the remaining rows; Tab writes the highlighted folder into the box so a path can be typed level by level",
          ja: "名前だけを入力すると現在のフォルダーの子フォルダーで絞り込み、余った行はファイル結果で埋めます。Tab で選択中のフォルダーを入力欄に補完でき、階層をたどって入力できます",
          es: "Un nombre suelto filtra las carpetas del directorio actual y las filas restantes las ocupan archivos; Tab escribe la carpeta seleccionada en el cuadro para ir escribiendo la ruta nivel a nivel",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "最近目录变少后光标收回到第一行，回车不会再没反应",
          en: "After the recent list shrinks the cursor returns to the first row, so Enter no longer goes silent",
          ja: "最近のフォルダーが減ったとき、カーソルは先頭行に戻るので、Enter が効かない状態になりません",
          es: "Cuando la lista reciente se acorta, el cursor vuelve a la primera fila y Enter ya no queda sin efecto",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "四套皮肤各用自己的行高、字号与圆角，不再共用一套骨架",
          en: "Each of the four styles now has its own row height, type size and corner radius instead of sharing one skeleton",
          ja: "4 つのスタイルがそれぞれ独自の行高・文字サイズ・角丸を使い、共通の骨格を共有しなくなりました",
          es: "Cada uno de los cuatro estilos usa su propia altura de fila, tamaño de letra y radio, en lugar de compartir un esqueleto",
        },
      },
    ],
  },
  {
    version: "1.4.8",
    date: "2026-12-04",
    title: {
      zh: "打开所在目录后能跟着跳转，快速切换关闭时从属项变灰",
      en: "Jump back to the folder opened from a result, and grey out Quick Switch's dependants when it is off",
      ja: "結果から開いたフォルダーへ戻れるようにし、クイックスイッチがオフのときは従属項目をグレー表示にします",
      es: "Vuelve a la carpeta abierta desde un resultado y atenúa los dependientes del cambio rápido cuando está desactivado",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "从结果打开所在目录后回到对话框，现在会跟着跳转到那个目录",
          en: "Coming back to a dialog after opening a folder from a result now jumps to that folder",
          ja: "結果からフォルダーを開いてダイアログに戻ると、そのフォルダーへ移動するようになりました",
          es: "Volver a un diálogo tras abrir una carpeta desde un resultado ahora salta a esa carpeta",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "快速切换关闭时，下面四项变灰不可点，重新打开即恢复原设置",
          en: "With Quick Switch off, the four rows below are greyed out and inert; turning it back on restores the previous settings",
          ja: "クイックスイッチがオフのとき、下の 4 項目はグレー表示で操作できません。オンに戻すと以前の設定がそのまま戻ります",
          es: "Con el cambio rápido desactivado, las cuatro filas de abajo quedan atenuadas e inactivas; al reactivarlo vuelven los ajustes anteriores",
        },
      },
    ],
  },
  {
    version: "1.4.7",
    date: "2026-12-04",
    title: {
      zh: "分区标题与行内文字对齐，四套皮肤共用一套间距变量",
      en: "Section titles start on the row's left edge, and all four skins read one set of spacing variables",
      ja: "区間見出しを行内テキストと同じ左端に揃え、4 つのスタイルが同じ余白変数を共有します",
      es: "Los títulos de sección arrancan en el borde izquierdo de las filas y los cuatro estilos comparten las variables de espaciado",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "分区标题与行内文字对齐到同一条左缘，不再向左悬出",
          en: "A section title now starts on the same left edge as the row text instead of hanging left of it",
          ja: "区間見出しは行内テキストと同じ左端から始まり、左に張り出さなくなりました",
          es: "El título de una sección empieza en el mismo borde izquierdo que el texto de las filas, sin sobresalir hacia la izquierda",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "四套皮肤的分区间距改由同一套变量给出，各皮肤数值照旧",
          en: "Section spacing in all four skins now comes from one set of variables, with each skin keeping its own numbers",
          ja: "4 つのスタイルの区間余白は同じ変数群から供給され、数値は各スタイル固有のままです",
          es: "Los márgenes de sección de los cuatro estilos salen de un mismo juego de variables, y cada estilo conserva sus cifras",
        },
      },
    ],
  },
  {
    version: "1.4.6",
    date: "2026-12-04",
    title: {
      zh: "设置页的分区边距收成一套数，发布日志按主线折叠",
      en: "Section spacing in settings is now one set of numbers, and the release log folds by minor line",
      ja: "設定ページの区間余白をひと組の数値に揃え、リリースログはマイナー系列で折りたたみます",
      es: "Los márgenes de sección de ajustes quedan en un solo juego de valores y el registro se pliega por línea menor",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "设置页分区间距收成四个数：内缩 16、标题 11、行 8、块距 12",
          en: "Section spacing in settings is down to four numbers — 16 inset, 11 header, 8 row, 12 block — each style stating its own",
          ja: "設定ページの区間余白は 4 つの数値に整理しました（内側 16 / 見出し 11 / 行 8 / ブロック間 12）。各スタイルが自前の値を持ちます",
          es: "Los márgenes de sección quedan en cuatro números — 16 de sangría, 11 de cabecera, 8 de fila, 12 entre bloques — y cada estilo declara los suyos",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "分区说明不再贴着标题下的分隔线，分隔线与行线同宽内缩",
          en: "A section's description no longer sits on the divider under its title, and that divider is inset to the width of the row rules",
          ja: "区間の説明文が見出し下の区切り線に貼り付かなくなり、区切り線も行の罫線と同じ幅で内側に寄せました",
          es: "La descripción de una sección ya no se pega a la línea bajo el título, y esa línea se sangra al ancho de las reglas de fila",
        },
      },
      {
        kind: "new",
        text: {
          zh: "发布日志只展开当前版本，历史按 1.x 折叠，组头吸顶、组尾可收起",
          en: "The release log opens only the current version; history folds by minor line, with the band stuck to the top and a collapse row at the end",
          ja: "リリースログは現行バージョンだけを開き、履歴はマイナー系列で折りたたみます。長い一覧では帯が上部に固定され、末尾から閉じられます",
          es: "El registro abre solo la versión actual; el historial se pliega por línea menor, con la banda fija arriba y una fila para cerrar al final",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "键盘焦点改用主题色描边，替换浏览器默认的黑色轮廓",
          en: "Keyboard focus now draws in the accent colour instead of the browser's default black outline",
          ja: "キーボードのフォーカスは、ブラウザ既定の黒い枠ではなくテーマ色の枠で描きます",
          es: "El foco de teclado se dibuja con el color de acento en lugar del contorno negro por defecto",
        },
      },
    ],
  },
  {
    version: "1.4.5",
    date: "2026-12-04",
    title: {
      zh: "打开权限的三档说清了，降权失败不再无声",
      en: "The three open-privilege modes now say what they do, and a failed downgrade is no longer silent",
      ja: "開く権限の 3 段階が実際の動作どおりに説明され、降格の失敗も見えるようになりました",
      es: "Los tres modos de permiso de apertura ya dicen qué hacen, y un descenso fallido deja de ser silencioso",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "「跟随应用」改为「继承 Kestrel 权限」，「普通权限」改为「与双击一致」",
          en: "“Follow Kestrel” is now “Inherit Kestrel's privilege”, “Normal” is now “Same as double-click”",
          ja: "「アプリに従う」は「Kestrel の権限を継承」、「通常権限」は「ダブルクリックと同じ」になりました",
          es: "«Seguir la aplicación» pasa a «Heredar el permiso de Kestrel» y «Permisos normales» a «Igual que doble clic»",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "三档各写明会不会弹 UAC、目标自身要管理员时怎么办",
          en: "Each mode states whether UAC appears, and what happens when the target itself needs administrator",
          ja: "各段階に UAC の有無と、対象自体が管理者を要する場合の動作を明記しました",
          es: "Cada modo indica si aparece UAC y qué ocurre si el propio destino exige administrador",
        },
      },
      {
        kind: "new",
        text: {
          zh: "降权打开失败时，设置页会写明哪个程序、什么时候提了权",
          en: "When a downgraded open fails, the settings page names the program and when it ran elevated",
          ja: "降格して開くのに失敗した場合、設定にプログラム名と昇格した時刻が出ます",
          es: "Si falla una apertura sin elevar, los ajustes indican qué programa y cuándo se elevó",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "回退到提权打开时写入日志，便于事后查明原因",
          en: "A fallback to an elevated open is logged, so the cause can be traced afterwards",
          ja: "昇格して開く方に切り替わった場合にログを残し、後から原因を追えるようにしました",
          es: "El cambio a una apertura elevada queda en el registro para poder rastrear la causa después",
        },
      },
    ],
  },
  {
    version: "1.4.4",
    date: "2026-12-03",
    title: {
      zh: "列表选中高亮与卡片左缘对齐，卡片投影在四周可见",
      en: "Selected rows start at the card edge; the card casts a shadow on all sides",
      ja: "一覧の選択ハイライトがカードと同じ左端にそろい、カードの影が四周に出ます",
      es: "La fila seleccionada empieza en el borde de la tarjeta y la tarjeta proyecta sombra por los cuatro lados",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "启动器选中行的高亮与上方卡片、标题左缘对齐",
          en: "The highlighted row in the launcher starts at the same left edge as the cards and heading above it",
          ja: "ランチャーで選択中の行のハイライトが、上のカードや見出しと同じ左端にそろいました",
          es: "La fila resaltada del lanzador empieza en el mismo borde izquierdo que las tarjetas y el título superiores",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "启动器卡片的投影在四周可见，不再像贴纸一样切边",
          en: "The launcher card casts a shadow on all four sides instead of looking cut out of the desktop",
          ja: "ランチャーのカードは四周に影が出て、背景から切り抜かれたように見えなくなりました",
          es: "La tarjeta del lanzador proyecta sombra por los cuatro lados y ya no parece recortada del fondo",
        },
      },
    ],
  },
  {
    version: "1.4.3",
    date: "2026-12-03",
    title: {
      zh: "设置窗口四角不再露白，桌面图标改为安装时勾选",
      en: "No white corners on the settings window; a desktop icon is opt-in at install",
      ja: "設定ウィンドウの四隅に白が出なくなり、デスクトップのアイコンは導入時に選ぶ形になりました",
      es: "Sin esquinas blancas en la ventana de ajustes; el icono del escritorio se elige al instalar",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "设置窗口的圆角处不再露出白边",
          en: "The settings window no longer shows white wedges where its corners are rounded",
          ja: "設定ウィンドウの角丸部分に白い縁が出なくなりました",
          es: "La ventana de ajustes ya no muestra bordes blancos en las esquinas redondeadas",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "桌面图标只在安装时勾选才创建，默认不创建",
          en: "A desktop icon is created only when its box is ticked during install; none by default",
          ja: "デスクトップのアイコンは導入時にチェックした場合だけ作成され、既定では作成しません",
          es: "El icono del escritorio solo se crea si se marca al instalar; de forma predeterminada no se crea",
        },
      },
    ],
  },
  {
    version: "1.4.2",
    date: "2026-12-03",
    title: {
      zh: "剪贴板提示改正，卸载不再留下守护任务",
      en: "The clipboard toast says copied; uninstall clears the watchdog task",
      ja: "クリップボードの通知が正しくなり、アンインストールで監視タスクも消えます",
      es: "El aviso del portapapeles dice copiado; desinstalar borra la tarea de vigilancia",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "剪贴板条目确认改为「已复制到剪贴板」，与其它复制提示一致",
          en: 'Clipboard entries confirm with "Copied to clipboard", matching the other copy hints',
          ja: "クリップボード項目の確認は「クリップボードにコピーしました」に揃いました",
          es: "Las entradas del portapapeles confirman con «Copiado al portapapeles», igual que los demás avisos de copia",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "卸载清掉守护任务；开关只在任务指向当前安装时算已装",
          en: "Uninstall removes the watchdog task; the switch counts as on only when the task points at this install",
          ja: "アンインストールで監視タスクを削除します。スイッチは現在のインストールを指す場合だけオンになります",
          es: "Desinstalar borra la tarea de vigilancia; el interruptor solo figura activo si apunta a esta instalación",
        },
      },
    ],
  },
  {
    version: "1.4.1",
    date: "2026-12-02",
    title: {
      zh: "命令预览的运行按钮恢复可用",
      en: "The preview's run button works again",
      ja: "プレビューの実行ボタンが再び機能します",
      es: "El botón ejecutar de la vista previa vuelve a funcionar",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "命令结果预览里的「运行」按钮此前点了没有反应",
          en: "The run button in a command's preview did nothing when clicked",
          ja: "コマンドのプレビューにある「実行」ボタンが、押しても反応しませんでした",
          es: "El botón de ejecutar en la vista previa de un comando no hacía nada al pulsarlo",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "剪贴板条目的确认提示改为已复制到剪贴板，不再说成粘贴",
          en: "Clipboard entries now confirm they were copied, not pasted",
          ja: "クリップボード項目の確認は「コピーしました」に変更（貼り付けではありません）",
          es: "Las entradas del portapapeles confirman que se copiaron, no que se pegaron",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "快捷笔记改为停止输入后再保存，不再每敲一个字写一次",
          en: "Quick notes save once typing pauses instead of on every keystroke",
          ja: "クイックメモは入力が止まってから保存し、1 文字ごとの書き込みをやめました",
          es: "Las notas rápidas se guardan al dejar de escribir, no con cada tecla",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "自动跳转目录的说明按新判据重写；绕道其它程序不跳时会说明原因",
          en: "The auto-jump description matches the new rule, and a detour through another app now says why nothing moved",
          ja: "自動移動の説明を新しい判定に合わせ、他のアプリ経由で移動しなかったときは理由を示します",
          es: "La descripción del salto automático sigue la nueva regla y avisa cuando un desvío por otra aplicación lo impide",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "清空剪贴板历史前会先确认，避免一次误点清光",
          en: "Clearing clipboard history asks first, so one stray click cannot wipe it",
          ja: "クリップボード履歴の消去は確認してから実行します",
          es: "Vaciar el historial del portapapeles pide confirmación antes de borrar",
        },
      },
    ],
  },
  {
    version: "1.4.0",
    date: "2026-12-02",
    title: {
      zh: "跟随资源管理器改看来源",
      en: "Explorer following now looks at where the return came from",
      ja: "エクスプローラーの追従は戻り元で判定",
      es: "Seguir al Explorador ahora mira de dónde se vuelve",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "跟随资源管理器不再按 5 秒计时，改为看上一次激活的窗口",
          en: "Following Explorer no longer runs on a 5-second clock: it looks at which window was active just before the dialog came back",
          ja: "エクスプローラーの追従は 5 秒の計時をやめ、直前に前面だったウィンドウで判定します",
          es: "Seguir al Explorador ya no usa un reloj de 5 segundos: mira qué ventana estuvo activa justo antes de volver",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "在资源管理器里慢慢挑目录，回来也能跟上",
          en: "Browsing Explorer at length now still counts: come back after two minutes and the dialog follows",
          ja: "エクスプローラーでじっくり選んでも追従します。2 分後に戻っても移動します",
          es: "Elegir con calma en el Explorador ahora sí cuenta: se puede volver dos minutos después y el diálogo sigue",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "绕道浏览器或聊天窗口再回来，不再误跳",
          en: "Dropping by a browser or a chat window on the way back no longer moves the dialog",
          ja: "途中でブラウザーやチャットを経由して戻っても、勝手に移動しません",
          es: "Pasar por un navegador o un chat de camino ya no mueve el diálogo",
        },
      },
    ],
  },
  {
    version: "1.3.22",
    date: "2026-12-02",
    title: {
      zh: "新对话框不再被自动带走",
      en: "New dialogs stay where the app put them",
      ja: "新しいダイアログは勝手に移動しない",
      es: "Los diálogos nuevos ya no se mueven solos",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "新打开的文件对话框不再自动跳到之前浏览的目录，目录只在用户操作后才变",
          en: "A file dialog the app just opened is no longer pulled to a folder browsed earlier: it opens where the app put it, and only a user action moves it",
          ja: "開いたばかりのファイルダイアログが、以前見たフォルダーへ勝手に移動しなくなりました。移動するのは利用者が操作したときだけです",
          es: "Un diálogo recién abierto ya no salta a una carpeta vista antes: se abre donde lo puso la aplicación y solo se mueve ante una acción del usuario",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "跟随资源管理器只对回到原对话框生效，且必须是打开之后 5 秒内的浏览",
          en: "Following Explorer now applies only when returning to the dialog that was left, and only to a browse made after it opened (within 5 seconds)",
          ja: "エクスプローラーの追従は、離れたダイアログに戻ったときだけ。しかもダイアログを開いた後の閲覧（5 秒以内）に限ります",
          es: "Seguir al Explorador solo vale al volver al diálogo del que se salió, y solo para una visita posterior a su apertura (5 segundos)",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "已在该目录、记录过期、记录早于对话框时分别记日志，不再白耗一次浏览",
          en: "Already-there, expired and pre-dialog records are now logged as distinct cases instead of silently burning a visit",
          ja: "既にその場所・期限切れ・ダイアログより前の記録を別々に記録し、閲覧を無駄に消費しないように",
          es: "Los casos ya-estás-ahí, caducado y anterior-al-diálogo se registran por separado y ya no gastan una visita",
        },
      },
    ],
  },
  {
    version: "1.3.21",
    date: "2026-12-02",
    title: {
      zh: "滑块看得见、窗口按皮肤、搜索支持通配符",
      en: "Visible sliders, per-style window sizes, wildcard search",
      ja: "スライダーを見やすく、ウィンドウを規格ごとに、検索にワイルドカード",
      es: "Deslizadores visibles, ventana por guía y búsqueda con comodines",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "滑块轨道与卡片几乎同色、只剩滑块头可见；现改为可见轨道并填出已选段",
          en: "Slider grooves (“max results” and friends) sat almost exactly on the card colour, leaving only the knob visible; the groove is now a tinted neutral and the selected part is filled",
          ja: "「最大件数」などのスライダーの溝がカードとほぼ同色で、つまみしか見えませんでした。溝を文字色の淡い色にし、選択部分を塗るように",
          es: "La ranura de los deslizadores se confundía con la tarjeta y solo se veía el tirador; ahora es un neutro tenue y la parte elegida va rellena",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "设置窗口按皮肤取尺寸：1028/1036/884/1004 宽，切皮肤即时生效",
          en: "The settings window no longer shares one 1040×720 canvas: each style gets its own derived size (Apple 1028×720, Fluent 1036×716, Material 884×766, Ant 1004×664) and resizes when the style changes",
          ja: "設定ウィンドウは 1040×720 の共通サイズをやめ、規格ごとの寸法に（Apple 1028×720、Fluent 1036×716、Material 884×766、Ant 1004×664）。切替時に即座に変更",
          es: "La ventana de ajustes ya no comparte 1040×720: cada guía tiene su tamaño (Apple 1028×720, Fluent 1036×716, Material 884×766, Ant 1004×664) y cambia al instante",
        },
      },
      {
        kind: "new",
        text: {
          zh: "搜索支持通配符：* 任意字符、? 单个字符，按整名匹配，默认关闭",
          en: "Search understands wildcards: * for any run, ? for one character, matched against the whole name (“report*” means it starts with that). Off by default; turn it on in Settings → Search → Wildcards",
          ja: "検索がワイルドカードに対応：* は任意の文字列、? は 1 文字、名前全体に一致（「報告*」はその語で始まる）。既定はオフ、設定 → 検索 → ワイルドカードで有効化",
          es: "La búsqueda admite comodines: * para cualquier secuencia y ? para un carácter, sobre el nombre completo («informe*» = empieza así). Desactivado por defecto; se activa en Ajustes → Búsqueda → Comodines",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "保存对话框里点保存后，后续对话框会被带到旧目录；现已修",
          en: "After clicking Save in a Save As dialog, the next dialog could be pulled to an earlier Explorer folder; the record is now dropped when the dialog it belonged to goes away",
          ja: "「名前を付けて保存」で保存した後、次のダイアログが以前のフォルダへ飛ばされることがある問題を修正。ダイアログが消えた時点で記録を破棄",
          es: "Tras pulsar Guardar en un diálogo «Guardar como», el siguiente diálogo podía saltar a una carpeta anterior; el registro se descarta al desaparecer su diálogo",
        },
      },
    ],
  },
  {
    version: "1.3.20",
    date: "2026-12-02",
    title: {
      zh: "分段控件也按皮肤取高度",
      en: "Segmented controls follow each style's height",
      ja: "セグメントコントロールも規格ごとの高さに",
      es: "Los controles segmentados siguen la altura de cada guía",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "外观页的分段控件此前四皮肤都是 30px，现按规范取 28/32/40/32",
          en: "The segmented controls on the appearance page were 30px in every style; they now take 28 / 32 / 40 / 32 as each spec states",
          ja: "外観ページのセグメントコントロールが全スタイル 30px だったのを、規格どおり 28/32/40/32 に",
          es: "Los controles segmentados medían 30px en todas las guías; ahora toman 28/32/40/32",
        },
      },
    ],
  },
  {
    version: "1.3.19",
    date: "2026-12-02",
    title: {
      zh: "控件按各自规范取值，面板快捷键补齐",
      en: "Controls sized per style, panel shortcuts filled in",
      ja: "コントロール寸法を規格ごとに、パネルのショートカットを補完",
      es: "Controles según cada guía y atajos de paneles completos",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "按钮与输入框按四套皮肤各自的规范取高度与圆角",
          en: "Buttons and text fields now take height and corner radius from each style's own spec: 28/22/6px on Apple, 32/24/4px on Fluent, 40/32/20/16px on Material, 32/24/6px on Ant",
          ja: "ボタンと入力欄の高さ・角丸を各規格の値に：Apple 28/22/6px、Fluent 32/24/4px、Material 40/32/20/16px、Ant 32/24/6px",
          es: "Botones y campos toman altura y radio de cada guía: Apple 28/22/6px, Fluent 32/24/4px, Material 40/32/20/16px, Ant 32/24/6px",
        },
      },
      {
        kind: "new",
        text: {
          zh: "Ctrl+2 打开窗口切换、Ctrl+3 打开快捷笔记，下拉里的按键标注真实可用",
          en: "Ctrl+2 opens the window switcher and Ctrl+3 quick notes; the key badges on those menu rows are real bindings now",
          ja: "Ctrl+2 でウィンドウ切り替え、Ctrl+3 でクイックメモを開く。メニュー行のキー表示は実際に効く",
          es: "Ctrl+2 abre el conmutador de ventanas y Ctrl+3 las notas rápidas; las teclas del menú ya funcionan",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "设置里的快捷键清单此前只有中文，现补上英、日、西、繁四语",
          en: "The shortcut list in settings only had Chinese; English, Japanese, Spanish and Traditional Chinese are filled in",
          ja: "設定のショートカット一覧が中国語のみだったのを、英語・日本語・スペイン語・繁体字に翻訳",
          es: "La lista de atajos solo estaba en chino; ya tiene inglés, japonés, español y chino tradicional",
        },
      },
    ],
  },
  {
    version: "1.3.18",
    date: "2026-12-02",
    title: {
      zh: "两个开关变成真行为，死命令清干净",
      en: "Two switches made real, dead commands cleared out",
      ja: "2つのスイッチを実装し、不要なコマンドを整理",
      es: "Dos interruptores reales y comandos muertos fuera",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "关掉「单击打开」后点击只选中、双击才打开；「记住上次查询」在隐藏后真的恢复",
          en: "Single-click open and remember-last-query did nothing before: turning single click off now only selects a row and a double click opens it, and the last query is restored after hiding as configured",
          ja: "「シングルクリックで開く」と「前回の検索語を記憶」が効いていなかったのを実装：オフでは行を選ぶだけでダブルクリックで開き、非表示後は設定どおり前回の検索語を復元",
          es: "Abrir con un clic y recordar la última búsqueda no hacían nada: al desactivar el clic simple solo se selecciona y el doble clic abre, y la última consulta se restaura tras ocultar",
        },
      },
      {
        kind: "new",
        text: {
          zh: "文件夹菜单新增「在此处新建文件夹…」，面板内命名，回车即建",
          en: "Folder action menu gains New folder here…, named inside the panel and created on Enter",
          ja: "フォルダーの操作メニューに「ここに新しいフォルダー…」を追加し、パネル内で名前を入れて Enter で作成",
          es: "El menú de carpetas añade Nueva carpeta aquí…, con el nombre escrito en el panel y creada al pulsar Enter",
        },
      },
      {
        kind: "new",
        text: {
          zh: "索引页可清空索引，搜索页可清除搜索记录，都先确认再执行",
          en: "Index page gains Empty index and the search page gains Clear search history, both confirmed first",
          ja: "索引ページに「インデックスを空にする」、検索ページに「検索履歴を消去」を追加し、どちらも確認後に実行",
          es: "La página de índice añade Vaciar índice y la de búsqueda Borrar historial, ambas con confirmación previa",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "删掉 7 条前端从未调用、也没有入口的命令，调用表重新对齐",
          en: "Seven commands the front end never called and no screen could reach are gone; the command list and the interface calls match again",
          ja: "画面から呼べなかった未使用コマンド7件を削除し、コマンド一覧と画面の呼び出しを一対一に戻した",
          es: "Se eliminan siete comandos que la interfaz nunca llamaba y ninguna pantalla alcanzaba; la lista de comandos y las llamadas vuelven a coincidir",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "弹窗四皮肤圆角 10/4/12/8px（实测）；动作菜单 Del 确实能删",
          en: "Checksum, rename, new folder and confirm sheets take each style's own corner radius (10 / 4 / 12 / 8px, measured in a rendered viewport), and the Del badge in the action menu now deletes",
          ja: "チェックサム・名前変更・新規フォルダー・確認の各シートが4つのスタイルごとの角丸（10 / 4 / 12 / 8px、同条件で実測）を持ち、操作メニューの Del 表示が実際に削除する",
          es: "Las hojas de suma de comprobación, renombrar, nueva carpeta y confirmación usan el radio de cada estilo (10 / 4 / 12 / 8px, medidos en vista renderizada), y la marca Del del menú ya borra",
        },
      },
    ],
  },
  {
    version: "1.3.17",
    date: "2026-12-02",
    title: {
      zh: "去掉假开关，窗口操作与确认框补到位",
      en: "Dead switches removed, window actions and confirmations made real",
      ja: "効かないスイッチを削除し、ウィンドウ操作と確認を実装",
      es: "Fuera interruptores falsos: acciones de ventana y confirmaciones reales",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "删掉两个从不生效的开关：文件内容搜索、窗口切换器",
          en: "Removed two switches that never did anything: file content search, window switcher",
          ja: "効かなかった2つのスイッチを削除：ファイル内容検索、ウィンドウ切替",
          es: "Eliminados dos interruptores inútiles: búsqueda en contenido y conmutador de ventanas",
        },
      },
      {
        kind: "new",
        text: {
          zh: "窗口列表按 Tab 可最小化、关闭、置顶、贴左/右半屏",
          en: "Tab in the window list now minimizes, closes, pins and snaps left/right",
          ja: "ウィンドウ一覧で Tab から最小化・閉じる・最前面・左右スナップ",
          es: "Tab en la lista de ventanas minimiza, cierra, fija y ajusta a izquierda/derecha",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "复制路径与取色结果也写进剪贴板历史，可再次粘贴",
          en: "Copied paths and picked colours now land in clipboard history too",
          ja: "コピーしたパスや取得した色もクリップボード履歴に残ります",
          es: "Las rutas copiadas y los colores elegidos también van al historial",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "托盘「显示」旁的快捷键跟随设置，不再写死 Alt+Space",
          en: "The tray shortcut label now follows the configured hotkey instead of a hard-coded Alt+Space",
          ja: "トレイのショートカット表示が設定に追従し、Alt+Space 固定ではなくなりました",
          es: "La etiqueta del atajo en la bandeja ahora sigue el ajuste guardado, no un Alt+Space fijo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "重命名、删除与重建索引改用面板内对话框，四皮肤一致",
          en: "Rename, delete and rebuild use in-panel sheets, consistent across all four skins",
          ja: "名前変更・削除・再構築をパネル内ダイアログに統一（4スキン共通）",
          es: "Renombrar, borrar y reindexar usan hojas internas, iguales en los cuatro estilos",
        },
      },
    ],
  },
  {
    version: "1.3.16",
    date: "2026-12-01",
    title: {
      zh: "置顶改成一个状态：对话框在前台才在最上，焦点一走就退出",
      en: "Topmost becomes a state: the box floats above the dialog only while the dialog has focus",
      ja: "最前面を状態として扱い、ダイアログが前面のときだけ上に浮かせます",
      es: "El orden superior pasa a ser un estado: la caja flota sobre el diálogo solo mientras este tiene el foco",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "层级改为状态切换，对话框失去焦点即取消置顶，不再来回穿越置顶层",
          en: "Z-order is now a state toggle: the box drops out of topmost as soon as the dialog loses focus, instead of bouncing through the band",
          ja: "重なり順を状態切替にし、ダイアログが前面でなくなれば最前面を解除します",
          es: "El orden ahora es un estado: la caja sale del modo superior en cuanto el diálogo pierde el foco",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "每秒最多 7 次的层级调用降到每次焦点切换 1 次，闪动从源头消失",
          en: "The up-to-seven-per-second z-order calls drop to one per focus change, so the flicker is gone at the source",
          ja: "毎秒最大7回の呼び出しを焦点切替ごとに1回に減らし、ちらつきの原因を断ちました",
          es: "Las hasta siete llamadas por segundo bajan a una por cambio de foco: el parpadeo desaparece de raíz",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复 1.3.15 里切换栏缩在对话框后面、看起来像不显示的问题",
          en: "Fixes the 1.3.15 regression where the box sat behind the dialog and looked like it had not opened",
          ja: "1.3.15 でダイアログの後ろに隠れて表示されないように見えた不具合を修正",
          es: "Corrige el fallo de 1.3.15 en el que la caja quedaba tras el diálogo y parecía no abrirse",
        },
      },
    ],
  },
  {
    version: "1.3.15",
    date: "2026-12-01",
    title: {
      zh: "快速切换不再和对话框抢层级，闪动随之消失",
      en: "Quick Switch stops fighting the dialog for z-order, so the flicker is gone",
      ja: "クイック切替がダイアログと重なり順を争わなくなり、ちらつきが消えました",
      es: "El cambio rápido deja de pelearse por el orden con el diálogo y el parpadeo desaparece",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "层级只在对话框移动且两者确实重叠时重设，不再按定时器反复触发",
          en: "Z-order is only re-asserted when the dialog moved and the two windows actually overlap, instead of on a timer",
          ja: "重なり順の再設定は、ダイアログが動いて実際に重なったときだけにしました",
          es: "El orden solo se reafirma cuando el diálogo se movió y las ventanas se solapan de verdad",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "日志里一秒最多 7 次的层级重设已归零，切换栏不再间歇性狂闪",
          en: "The up-to-seven-per-second z-order churn is gone; the box no longer flickers wildly",
          ja: "毎秒最大7回の重なり順の再設定をなくし、激しいちらつきを解消しました",
          es: "Ya no hay hasta siete reajustes por segundo: la caja deja de parpadear sin control",
        },
      },
    ],
  },
  {
    version: "1.3.14",
    date: "2026-12-01",
    title: {
      zh: "快速切换的选中高亮只留一层，界面风格按四套规范各自成形",
      en: "Quick Switch draws one selection layer; the style picker follows each spec",
      ja: "クイック切替の選択ハイライトを1層に、スタイル選択は各規格どおりに",
      es: "El cambio rápido usa una sola capa de selección y el selector de estilo sigue cada norma",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "快速切换的选中高亮不再压住「最近访问的目录」标题，也不与行底色叠成两层",
          en: "The Quick Switch highlight no longer runs over the “Recently visited” heading or stacks a second block underneath it",
          ja: "クイック切替のハイライトが「最近アクセスしたフォルダー」の見出しに重ならず、行の下地と二重にもなりません",
          es: "El resaltado del cambio rápido ya no invade el encabezado de carpetas recientes ni se duplica bajo la fila",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "去掉每次按键都重绘的整块高亮层，快速切换里的闪动因此消失",
          en: "Removed the full-width highlight layer that repainted on every keystroke, which is what made Quick Switch flicker",
          ja: "キー入力のたびに再描画していた帯状ハイライトを廃止し、クイック切替のちらつきを解消しました",
          es: "Se eliminó la capa de resaltado que se redibujaba con cada tecla, causante del parpadeo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "四张风格卡不再共用一套圆角，各按规范取 10/4/12/8",
          en: "The four style previews take their own corner radius and inset (HIG 10, Fluent 4, M3 12, Ant 8) instead of one shared set",
          ja: "スタイル選択の4枚のカードが自前の角丸と余白を使用（HIG 10、Fluent 4、M3 12、Ant 8）",
          es: "Las cuatro tarjetas de estilo usan su propio radio y margen (HIG 10, Fluent 4, M3 12, Ant 8)",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "Ant 的预览卡不再被全宽栏位拉成横幅，行高不再被两行文案撑破",
          en: "Ant's preview cards are no longer stretched into banners by the full-width column, and its rows no longer grow past their declared height",
          ja: "Ant のカードが全幅カラムで横長に伸びる問題と、2行の説明で行高が崩れる問題を修正しました",
          es: "Las tarjetas de Ant ya no se estiran como pancartas en la columna completa y sus filas respetan su altura",
        },
      },
    ],
  },
  {
    version: "1.3.13",
    date: "2026-12-01",
    title: {
      zh: "排除目录改为可折叠的分类卡片，四套皮肤各自对齐",
      en: "Exclusions become collapsible category cards, aligned per skin",
      ja: "除外フォルダを折りたたみ式の分類カードにし、各スキンで整えました",
      es: "Las exclusiones pasan a tarjetas plegables por categoría, ajustadas por estilo",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "四类排除项各成一张卡片，默认折叠，点表头整行展开",
          en: "System and programs, build output, AI tools and models, and added folders each get their own card, collapsed by default and opened from the whole header row",
          ja: "システムとプログラム、ビルド生成物、AI ツールとモデル、追加フォルダーがそれぞれカードになり、既定は折りたたみ。見出し行のどこを押しても開きます",
          es: "Sistema y programas, compilación, herramientas y modelos de IA y carpetas añadidas tienen su propia tarjeta, plegada por defecto y se abre desde toda la fila de título",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "表头显示已启用数量，有关闭项时转琥珀色，不展开也能看出",
          en: "Each header shows how many entries are on, turning amber when something is switched off, so a changed category is visible without expanding it",
          ja: "見出しに有効数を表示し、オフにした項目があると琥珀色になります。開かなくても変更に気づけます",
          es: "La cabecera muestra cuántas entradas están activas y se vuelve ámbar si alguna está desactivada, sin necesidad de desplegarla",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "四套风格各按规范取行高与内距，不再共用一套数值",
          en: "Each style now takes its own row heights and padding (HIG 62/34, Fluent 54/44, M3 56/44, Ant 40/32) instead of sharing one set that skewed when switching",
          ja: "各スキンが自前の行高と余白を使用（HIG 62/34、Fluent 54/44、M3 56/44、Ant 40/32）。共通値による崩れを解消しました",
          es: "Cada estilo usa sus propias alturas y márgenes (HIG 62/34, Fluent 54/44, M3 56/44, Ant 40/32) en lugar de compartir un único juego",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修掉排除区与相邻设置块之间忽大忽小的间距，卡片间距统一为 8px",
          en: "Fixed the uneven gaps around the exclusions block; card spacing is now a constant 8px",
          ja: "除外ブロック周辺の不揃いな余白を修正し、カード間隔を 8px に統一しました",
          es: "Corregidos los espacios desiguales del bloque de exclusiones; la separación entre tarjetas es ahora de 8px",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "点「添加排除」时，选择文件夹对话框不再被启动器窗口挡住",
          en: "The folder picker no longer opens behind the launcher window when adding an exclusion",
          ja: "「除外を追加」でフォルダー選択ダイアログがランチャーの後ろに隠れなくなりました",
          es: "El selector de carpetas ya no queda detrás de la ventana del lanzador al añadir una exclusión",
        },
      },
    ],
  },
  {
    version: "1.3.12",
    date: "2026-12-01",
    title: {
      zh: "排除目录分组显示，预设项改为开关",
      en: "Exclusions are grouped, and built-in entries become switches",
      ja: "除外フォルダを分類し、プリセットはスイッチに",
      es: "Las exclusiones se agrupan y las entradas predefinidas pasan a interruptores",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "排除项分为系统与程序目录、开发与构建产物、AI 工具与模型三类，另设自定义目录",
          en: "Exclusions are split into system and program folders, build output, and AI tools and models, plus user-added folders",
          ja: "除外項目をシステムとプログラム、ビルド生成物、AI ツールとモデルの 3 分類と追加フォルダーに分けました",
          es: "Las exclusiones se dividen en sistema y programas, compilación, y herramientas y modelos de IA, más carpetas añadidas",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "每行显示一个目录的完整路径，一屏能看清排除的到底是什么",
          en: "One folder per line with its full path, so it is clear what is actually excluded",
          ja: "1 行に 1 フォルダーの完全なパスを表示し、何が除外されているか分かるようにしました",
          es: "Una carpeta por línea con su ruta completa, para ver qué se excluye en realidad",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "预设项改用复选框开关，默认启用；预设不能删除，自定义目录仍可增删",
          en: "Built-in entries get an on/off checkbox, on by default; they cannot be deleted, while added folders still can",
          ja: "プリセットはチェックボックスでオン・オフでき、既定はオン。削除はできず、追加したフォルダーは削除できます",
          es: "Las entradas predefinidas usan una casilla, activadas por defecto; no se borran y las carpetas añadidas sí",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "补充更多小众 AI 工具与本地模型目录，覆盖不同用户的安装习惯",
          en: "More niche AI tools and local model folders are covered, so other setups are handled too",
          ja: "より多くの AI ツールとローカルモデルのフォルダーに対応し、他の環境でも効きます",
          es: "Se cubren más herramientas de IA poco comunes y carpetas de modelos locales, para otras instalaciones",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "旧版本中手动移除过的预设项，升级后保持关闭，不会自行恢复",
          en: "A built-in entry removed in an older version stays off after upgrading instead of coming back",
          ja: "以前のバージョンで削除したプリセットは、更新後もオフのままで戻りません",
          es: "Una entrada quitada en una versión anterior sigue desactivada tras actualizar, en lugar de volver",
        },
      },
    ],
  },
  {
    version: "1.3.11",
    date: "2026-12-01",
    title: {
      zh: "AI 工具的临时目录不再进索引",
      en: "AI tool scratch folders stay out of the index",
      ja: "AI ツールの一時フォルダを索引に含めない",
      es: "Las carpetas temporales de las herramientas de IA quedan fuera del índice",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "默认排除 temp_* 编号目录，以及主流 AI 工具的会话与缓存目录",
          en: "Numbered temp_* folders and the session and cache folders of mainstream AI tools are excluded by default",
          ja: "temp_* の番号付きフォルダと主要 AI ツールのセッション・キャッシュを既定で除外します",
          es: "Se excluyen por defecto las carpetas numeradas temp_* y las de sesión y caché de las herramientas de IA más usadas",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "排除项按目录名匹配，用户目录在 D 盘或已改名时同样生效",
          en: "Exclusions match by folder name, so they work when the profile lives on another drive or has been renamed",
          ja: "除外はフォルダ名で照合するため、ユーザーフォルダが別ドライブや別名でも有効です",
          es: "Las exclusiones se comparan por nombre de carpeta, así que funcionan con el perfil en otro disco o con otro nombre",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "已有配置自动升级一次，手动改过的排除列表保持原样",
          en: "Existing settings upgrade once; a list edited by hand is left alone",
          ja: "既存の設定は一度だけ自動更新され、手動で編集したリストは変更されません",
          es: "Los ajustes existentes se actualizan una vez; una lista editada a mano no se toca",
        },
      },
    ],
  },
  {
    version: "1.3.10",
    date: "2026-12-01",
    title: {
      zh: "保存快二十倍，空闲几乎不耗电",
      en: "Saves are 20 times faster, and idling costs almost nothing",
      ja: "保存が約20倍速く、待機中の消費はほぼゼロに",
      es: "Guardar es 20 veces más rápido y estar inactivo casi no cuesta",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "索引快照改为批量写入压缩器，保存从二十秒降到半秒以内",
          en: "Snapshots are buffered before compression: saving drops from twenty seconds to under half a second",
          ja: "索引の書き出しをまとめて圧縮するようにし、保存が20秒から0.5秒未満になりました",
          es: "Las instantáneas se agrupan antes de comprimir: guardar pasa de veinte segundos a menos de medio",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "大型目录两分钟内不再重复遍历，空闲时的 CPU 占用明显下降",
          en: "Large folders are no longer re-walked every few seconds, which noticeably lowers idle CPU use",
          ja: "大きなフォルダを数秒ごとに走査しなくなり、待機中の CPU 使用率が下がりました",
          es: "Las carpetas grandes ya no se recorren cada pocos segundos, lo que baja el uso de CPU en reposo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "排除项只编译一次，每个文件事件不再重复展开与环境变量匹配",
          en: "The exclusion list is compiled once instead of for every file event",
          ja: "除外リストは一度だけ展開され、ファイルイベントごとの再計算がなくなりました",
          es: "La lista de exclusiones se compila una vez y no en cada evento de archivo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "排除项只编译一次，每个文件事件不再重复展开与环境变量匹配",
          en: "The exclusion list is compiled once instead of for every file event",
          ja: "除外リストは一度だけ展開され、ファイルイベントごとの再計算がなくなりました",
          es: "La lista de exclusiones se compila una vez y no en cada evento de archivo",
        },
      },
    ],
  },
  {
    version: "1.3.9",
    date: "2026-12-01",
    title: {
      zh: "文件变化不再被丢弃",
      en: "File changes are no longer dropped",
      ja: "ファイル変更の取りこぼしを解消",
      es: "Los cambios de archivo ya no se pierden",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "文件监听改为按 400 毫秒批量落盘，持续写入时不再丢弃变更",
          en: "Watcher events are applied every 400 ms, so a disk that never goes quiet no longer loses changes",
          ja: "ファイル監視は 400 ミリ秒ごとにまとめて反映され、変更を取りこぼしません",
          es: "Los eventos se aplican cada 400 ms: un disco siempre ocupado ya no pierde cambios",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "持续的写入不再触发多余的溢出重建请求",
          en: "A steady stream of writes no longer asks for a pointless rebuild",
          ja: "絶え間ない書き込みで不要な再構築を要求しなくなりました",
          es: "Una ráfaga constante de escrituras ya no pide una reconstrucción inútil",
        },
      },
    ],
  },
  {
    version: "1.3.8",
    date: "2026-12-01",
    title: {
      zh: "切换更快、索引更安静",
      en: "Faster switching, a quieter index",
      ja: "切り替えが速く、索引が静かに",
      es: "Cambio más rápido e índice más silencioso",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "快速切换栏不再等待对话框，慢到数秒才出现的问题已修复",
          en: "The Quick Switch bar no longer waits for the dialog: text and folder reads moved off the event thread, so the 4-second appearances are gone",
          ja: "クイック切替バーがダイアログの準備を待たなくなりました。4 秒かかる現象は解消します",
          es: "La barra de cambio rápido ya no espera al diálogo: las lecturas salieron del hilo de eventos",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "索引不再反复全量重建，全量扫描最多 30 分钟一次",
          en: "The index no longer rebuilds in a loop: at most one full walk per 30 minutes, and the walk's own events no longer trigger the next",
          ja: "索引の全走査が繰り返されなくなりました（30 分に最大 1 回）",
          es: "El índice ya no se reconstruye en bucle: como máximo un recorrido cada 30 minutos",
        },
      },
      {
        kind: "new",
        text: {
          zh: "AppData 与临时目录默认排除，可手动移除并需确认",
          en: "AppData and the temp folder are excluded by default; either one can be removed after a warning",
          ja: "AppData と一時フォルダーは既定で除外されます（手動で外せます・確認あり）",
          es: "AppData y la carpeta temporal se excluyen por defecto; se pueden quitar con aviso",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "Apple 外观下开关打开时显示强调色，不再像不可用",
          en: "In the Apple style an on switch is filled with the accent colour instead of looking greyed out",
          ja: "Apple スタイルでオン時のスイッチがアクセント色になります",
          es: "En el estilo Apple el interruptor activo usa el color de acento",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "索引进度每秒刷新，输入时不再被打断",
          en: "Index progress updates once a second and no longer interrupts typing",
          ja: "索引の進捗は 1 秒に 1 回になり、入力の邪魔をしません",
          es: "El progreso del índice se actualiza una vez por segundo y no interrumpe la escritura",
        },
      },
    ],
  },
  {
    version: "1.3.7",
    date: "2026-11-30",
    title: {
      zh: "快速切换跳转修正",
      en: "Quick Switch jump fixes",
      ja: "クイック切替の移動を修正",
      es: "Correcciones al salto de cambio rápido",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "跳转没有生效时不再弹出资源管理器窗口",
          en: "A jump that does not land no longer opens a File Explorer window",
          ja: "移動できなかったときにエクスプローラーを開かないようにしました",
          es: "Un salto fallido ya no abre una ventana del Explorador",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "选中文件只填入对话框，跳转失败也不会直接打开该文件",
          en: "A chosen file only fills the dialog; a failed jump no longer launches it",
          ja: "選んだファイルはダイアログに入るだけで、開いてしまいません",
          es: "Un archivo elegido solo rellena el diálogo y ya no se abre solo",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "跳转后切换栏的当前目录不再回退到上一个文件夹",
          en: "After a jump the bar keeps the new folder instead of falling back",
          ja: "移動後も切り替えバーの現在地が前のフォルダーに戻りません",
          es: "Tras un salto la barra conserva la carpeta nueva",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "系统对话框短暂无响应时，写入路径不再被判为失败",
          en: "A briefly unresponsive dialog no longer counts the path write as failed",
          ja: "ダイアログの一時的な無応答でパスの書き込みを失敗扱いにしません",
          es: "Un diálogo lento ya no hace fallar la escritura de la ruta",
        },
      },
    ],
  },
  {
    version: "1.3.6",
    date: "2026-11-30",
    title: {
      zh: "Ant 风格留白与卡顿修正",
      en: "Ant spacing and stutter fixes",
      ja: "Ant の余白と引っかかりを修正",
      es: "Correcciones de márgenes y tirones en Ant",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "Ant Design 风格的内容区改为通栏，左右留白一致",
          en: "The Ant Design pane uses a full-width column with even gutters",
          ja: "Ant Design の内容を全幅にし、左右の余白を揃えました",
          es: "El panel Ant Design ocupa todo el ancho con márgenes parejos",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "删除文件不再重建整个索引，索引刷新时占用明显下降",
          en: "Deleting files no longer rebuilds the whole index, so refresh costs far less",
          ja: "ファイル削除でインデックス全体を再構築せず、更新時の負荷が下がりました",
          es: "Borrar archivos ya no reconstruye todo el índice y el refresco cuesta menos",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "系统对话框无响应时不再拖住设置窗口与切换栏",
          en: "An unresponsive system dialog no longer stalls the settings window or the switch bar",
          ja: "システムダイアログが応答しない場合でも設定画面が固まりません",
          es: "Un diálogo del sistema bloqueado ya no congela los ajustes ni la barra",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "索引缓冲区溢出后的重建改为限频，避免反复扫描磁盘",
          en: "Rebuilds after a watcher overflow are rate-limited instead of rescanning the disks",
          ja: "監視バッファ溢れ後の再構築を間引き、ディスクの再走査を抑えました",
          es: "Las reconstrucciones tras un desbordamiento se limitan en frecuencia",
        },
      },
    ],
  },
  {
    version: "1.3.5",
    date: "2026-11-30",
    title: {
      zh: "快捷键设置与索引可靠性修正",
      en: "Shortcut settings and index reliability fixes",
      ja: "ショートカット設定とインデックスの信頼性を修正",
      es: "Correcciones de atajos y fiabilidad del índice",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "快速切换快捷键设置现在真正生效",
          en: "The Quick Switch shortcut setting now takes effect",
          ja: "クイック切り替えのショートカット設定が反映されるように",
          es: "La configuración del atajo de cambio rápido ahora surte efecto",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "索引不再因自身写入反复刷新，缓存年龄保持准确",
          en: "The index no longer refreshes itself, keeping the cache age accurate",
          ja: "インデックスが自身の書き込みで更新され続けなくなりました",
          es: "El índice deja de actualizarse a causa de sus propias escrituras",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "更新时按桌面图标的实际状态处理快捷方式",
          en: "Updates handle the desktop shortcut from the icon on disk",
          ja: "更新時はデスクトップアイコンの実際の状態でショートカットを処理",
          es: "Las actualizaciones usan el icono real del escritorio para el acceso directo",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "索引缓冲区溢出时自动全量重建",
          en: "A full rebuild starts automatically when the watcher overflows",
          ja: "監視バッファの溢れ時に自動で全再構築を開始",
          es: "Una saturación del monitor inicia una reconstrucción completa",
        },
      },
    ],
  },
  {
    version: "1.3.4",
    date: "2026-11-30",
    title: {
      zh: "主快捷键可以单独关闭",
      en: "The main shortcut can be switched off on its own",
      ja: "メインのショートカットを個別にオフに",
      es: "El atajo principal se puede desactivar por separado",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "快捷键页可关闭主快捷键，组合键交还系统后只留双击 Ctrl",
          en: "The shortcuts page can switch the main shortcut off, handing the combination back to the system",
          ja: "ショートカット画面でメインのショートカットをオフにでき、キーの組み合わせはシステムに返ります",
          es: "La página de atajos desactiva el atajo principal y devuelve la combinación al sistema",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "双击 Ctrl 呼出后不再一闪即隐",
          en: "A double Ctrl no longer makes the launcher appear and vanish",
          ja: "Ctrl の 2 回押しで呼び出したウィンドウがすぐ消えなくなりました",
          es: "El doble Ctrl ya no hace que el lanzador aparezca y desaparezca",
        },
      },
    ],
  },
  {
    version: "1.3.3",
    date: "2026-11-29",
    title: {
      zh: "桌面快捷方式可以自行开关",
      en: "The desktop shortcut answers to a switch",
      ja: "デスクトップショートカットを切り替え可能に",
      es: "El acceso directo del escritorio tiene su propio interruptor",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "常规设置新增「桌面快捷方式」开关，桌面图标可随时创建或移除",
          en: "General settings gains a desktop-shortcut switch that creates or removes the icon",
          ja: "一般設定に「デスクトップショートカット」スイッチが加わり、アイコンをいつでも作成・削除できます",
          es: "Ajustes generales añade un interruptor que crea o elimina el icono del escritorio",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "更新与安装按开关处理桌面图标，关闭后不会再凭空出现",
          en: "Updates and installs follow the switch instead of dropping an icon back on the desktop",
          ja: "更新・インストール時もスイッチに従い、オフならアイコンが復活しません",
          es: "Las actualizaciones respetan el interruptor y no devuelven el icono por su cuenta",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "Apple 风格设置窗口只保留关闭圆点，圆点内画出叉号",
          en: "The Apple style settings window keeps only the close dot, now with a cross inside",
          ja: "Apple スタイルの設定画面は閉じるボタンだけになり、丸の中に×が入ります",
          es: "La ventana de ajustes estilo Apple conserva solo el punto de cerrar, ahora con una cruz dentro",
        },
      },
    ],
  },
  {
    version: "1.3.2",
    date: "2026-11-29",
    title: {
      zh: "搜索索引跟上磁盘的变化",
      en: "The search index keeps up with the disk",
      ja: "検索インデックスがディスクの変化に追従します",
      es: "El índice de búsqueda sigue los cambios del disco",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "新建、移动或重建的文件夹与文件立刻出现在搜索结果里",
          en: "Folders and files that are created, moved or rebuilt turn up in search at once",
          ja: "作成・移動・作り直したフォルダーとファイルがすぐ検索結果に現れます",
          es: "Las carpetas y archivos creados, movidos o regenerados aparecen de inmediato en la búsqueda",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "运行期间进入索引的内容，重启后不会再退回旧快照",
          en: "A restart no longer falls back to an old snapshot and drops what was indexed",
          ja: "再起動しても古いスナップショットに戻らず、索引済みの内容が消えません",
          es: "Reiniciar ya no vuelve a una instantánea antigua ni descarta lo indexado",
        },
      },
    ],
  },
  {
    version: "1.3.1",
    date: "2026-11-29",
    title: {
      zh: "Apple 风格设置窗口的外框修正",
      en: "Frame fixes for the Apple style settings window",
      ja: "Apple スタイル設定画面の枠まわりの修正",
      es: "Correcciones del marco en los ajustes del estilo Apple",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "Apple 风格设置窗口的三个圆点居中在标题带内，上方不再贴边",
          en: "The three dots of the Apple style sit centred in the title band, with room above",
          ja: "Apple スタイルの 3 つのボタンはタイトル帯の中央に置かれ、上に余白が付きます",
          es: "Los tres puntos del estilo Apple quedan centrados en la franja del título, con margen arriba",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "Apple 风格设置页的侧栏改为浅灰，内容区保持白色",
          en: "The Apple style page paints its sidebar grey and keeps the content white",
          ja: "Apple スタイルの設定画面はサイドバーを淡いグレーにし、本文は白のまま",
          es: "La página del estilo Apple pinta la barra lateral en gris y deja el contenido en blanco",
        },
      },
    ],
  },
  {
    version: "1.3.0",
    date: "2026-11-29",
    title: {
      zh: "界面风格可在四种设计规范之间切换",
      en: "The interface can follow any of four design languages",
      ja: "インターフェースのスタイルを 4 つのデザイン言語から選べます",
      es: "La interfaz puede seguir cualquiera de cuatro lenguajes de diseño",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "外观新增界面风格：四种设计规范各自一套骨架，可随时切换",
          en: "Appearance gains a style picker, each design language with a layout of its own",
          ja: "外観に「スタイル」を追加。4 つのデザイン言語がそれぞれ独自のレイアウトを持ちます",
          es: "Apariencia añade un selector de estilo, cada lenguaje de diseño con su propia estructura",
        },
      },
      {
        kind: "new",
        text: {
          zh: "启动器与快速切换栏随风格一起改变，搜索栏与行高各不相同",
          en: "The launcher and the quick switch bar follow the style, with their own search field and row height",
          ja: "ランチャーとクイック切り替えバーもスタイルに追従し、検索欄と行の高さが変わります",
          es: "El buscador y la barra de cambio rápido siguen el estilo, con su campo de búsqueda y altura de fila",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "圆角设置改为相对所选风格的倍率，切换风格后不会变成直角",
          en: "The corner radius setting becomes a multiplier of the chosen style, so switching never leaves square corners",
          ja: "角丸の設定は選択中のスタイルに対する倍率になり、切り替えても角が立ちません",
          es: "El ajuste de esquinas pasa a ser un multiplicador del estilo elegido, así que al cambiar no quedan esquinas rectas",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "界面风格与亮暗主题、配色方案彼此独立，可自由组合",
          en: "Interface style is independent of the light or dark theme and of the colour scheme, and combines freely",
          ja: "スタイルは明暗テーマや配色とは独立しており、自由に組み合わせられます",
          es: "El estilo es independiente del tema claro u oscuro y del esquema de color, y se combinan libremente",
        },
      },
    ],
  },
  {
    version: "1.2.29",
    date: "2026-11-28",
    title: {
      zh: "启动器能像“运行”对话框一样执行命令",
      en: "The launcher runs commands the way the Run dialog does",
      ja: "ランチャーが「ファイル名を指定して実行」と同じようにコマンドを実行します",
      es: "El buscador ejecuta comandos igual que el cuadro Ejecutar",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "输入路径、程序加参数、shell: 文件夹或网址时，第一条结果可直接运行",
          en: "A path, a program with arguments, a shell: folder or a URL becomes the first result and runs from there",
          ja: "パス、引数付きのプログラム、shell: フォルダ、URL を入力すると、先頭の結果からそのまま実行できます",
          es: "Una ruta, un programa con argumentos, una carpeta shell: o una URL pasa a ser el primer resultado y se ejecuta desde ahí",
        },
      },
      {
        kind: "new",
        text: {
          zh: "执行过的命令写入系统“运行”的历史，两处共用一份列表",
          en: "Commands that are run join the system Run history, so both places show one list",
          ja: "実行したコマンドはシステムの「ファイル名を指定して実行」の履歴に加わり、両方で同じ一覧になります",
          es: "Los comandos ejecutados se añaden al historial del cuadro Ejecutar del sistema, así que ambos muestran una sola lista",
        },
      },
      {
        kind: "new",
        text: {
          zh: "以管理员身份运行的启动器，执行命令时不再附带自己的权限",
          en: "A launcher running as administrator no longer lends its rights to the commands it starts",
          ja: "管理者として実行中のランチャーでも、コマンドは元の権限のまま起動します",
          es: "Un buscador abierto como administrador ya no cede sus permisos a los comandos que inicia",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "两个普通单词仍按搜索处理，以 > 开头才当作命令执行",
          en: "Two plain words stay a search phrase; a leading > marks the input as a command",
          ja: "単語二つの入力は検索のままで、先頭が > のときだけコマンドとして実行します",
          es: "Dos palabras sueltas siguen siendo una búsqueda; solo un > inicial indica un comando",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "输入命令的前半段时，历史里执行过的完整命令会作为一条结果出现",
          en: "Half a command brings up the full command from history as one of the results",
          ja: "コマンドの前半を入力すると、履歴にある完全なコマンドが結果として現れます",
          es: "Media orden hace aparecer el comando completo del historial como un resultado",
        },
      },
    ],
  },
  {
    version: "1.2.28",
    date: "2026-11-27",
    title: {
      zh: "窗口不再被系统焦点抖动关掉，快捷键能否响应可查",
      en: "The launcher no longer closes itself on a system focus bounce, and shortcut presses are recorded",
      ja: "システムのフォーカス変動でウィンドウが閉じなくなり、ショートカットの反応を記録します",
      es: "La ventana ya no se cierra por un cambio de foco del sistema y cada pulsación del atajo queda registrada",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "窗口出现后 1.5 秒内被桌面或任务栏抢走前台时会取回焦点，不再一闪就消失",
          en: "Within 1.5 s of appearing, the launcher takes the focus back from the desktop instead of vanishing",
          ja: "表示後 1.5 秒以内にデスクトップやタスクバーへフォーカスが移ると、消えずにフォーカスを取り戻します",
          es: "En los 1,5 s posteriores a aparecer, el buscador recupera el foco del escritorio en lugar de desaparecer",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "双击 Ctrl 只在两次单独按下时触发，复制粘贴不再误开启动器",
          en: "Double Ctrl fires only on two bare presses; Ctrl+C then Ctrl+V no longer opens the launcher",
          ja: "ダブル Ctrl は単独押しが二回のときだけ反応し、コピーと貼り付けで起動器が開かなくなりました",
          es: "El doble Ctrl solo se activa con dos pulsaciones sueltas; copiar y pegar ya no abre el buscador",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "快捷键无响应时，日志能区分按键有没有送到程序",
          en: "When the shortcut does not respond, the log tells a delivered press apart from a missing one",
          ja: "ショートカットが反応しないとき、押下が届いたかどうかをログで区別できます",
          es: "Cuando el atajo no responde, el registro distingue una pulsación recibida de una que no llegó",
        },
      },
    ],
  },
  {
    version: "1.2.27",
    date: "2026-11-25",
    title: {
      zh: "快捷键唤醒更稳，焦点抖动不再让窗口闪掉",
      en: "The shortcut wakes the launcher reliably; a focus bounce no longer hides it",
      ja: "ショートカットでの呼び出しが安定し、フォーカスの揺れで消えなくなりました",
      es: "El atajo abre el buscador de forma fiable y un cambio de foco ya no lo oculta",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "窗口刚出现时被抢走焦点会重新取得，不再一闪而过",
          en: "A focus grab right after opening no longer makes the window vanish",
          ja: "表示直後にフォーカスを奪われても取得し直し、一瞬で消えなくなりました",
          es: "Recuperar el foco al abrir evita que la ventana desaparezca de inmediato",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "主快捷键注册失败会记入日志并自动重试，不再整段会话失效",
          en: "A refused shortcut is logged and retried instead of staying dead",
          ja: "ショートカットの登録失敗を記録し、自動で再試行します",
          es: "Un atajo rechazado se registra y se reintenta en lugar de quedar inactivo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "对话框未被识别为文件对话框时记录程序与原因，便于定位",
          en: "An unrecognised dialog now records the program and the reason",
          ja: "ファイルダイアログと判定されなかった場合にプログラム名と理由を記録します",
          es: "Un diálogo no reconocido registra el programa y el motivo",
        },
      },
    ],
  },
  {
    version: "1.2.26",
    date: "2026-11-18",
    title: {
      zh: "窗口改为原生圆角，背景透明度不再影响文字",
      en: "Native rounded window corners and transparency that leaves text clear",
      ja: "ウィンドウがネイティブの角丸になり、背景の透明度が文字に影響しなくなりました",
      es: "Esquinas redondeadas nativas y transparencia que no afecta al texto",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "窗口四角改为原生圆角，边缘不再露出方形边框",
          en: "Window corners use the system rounding, with no square edge left behind",
          ja: "ウィンドウの四角がシステムの角丸になり、四角い縁が出なくなりました",
          es: "El sistema redondea las esquinas y ya no aparece un borde cuadrado",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "背景模糊开关已移除，界面不再出现局部模糊",
          en: "The background blur switch is gone, so no area stays partly blurred",
          ja: "背景ぼかしの切り替えを削除し、一部だけぼかされる現象がなくなりました",
          es: "Se retiró el interruptor de desenfoque y ya no hay zonas parcialmente borrosas",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "透明度只调整背景，最低档位也保证文字清晰",
          en: "Transparency affects only the background; text stays clear at every level",
          ja: "透明度は背景だけに影響し、最も低い設定でも文字は鮮明です",
          es: "La transparencia solo afecta al fondo; el texto sigue nítido en todo ajuste",
        },
      },
    ],
  },
  {
    version: "1.2.25",
    date: "2026-11-18",
    title: {
      zh: "窗口设置现在真正生效，双击名称可还原默认值",
      en: "Window settings now take effect; double-click a label to reset it",
      ja: "ウィンドウ設定が実際に反映され、名前のダブルクリックで初期化できます",
      es: "La configuración de ventana ahora se aplica; doble clic en el nombre para restaurar",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "透明度滑块现在能改变窗口的通透程度",
          en: "The opacity slider now changes how see-through the window is",
          ja: "不透明度スライダーがウィンドウの透け具合を変更できるようになりました",
          es: "El control de opacidad cambia la transparencia de la ventana",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "背景模糊开关可切换毛玻璃效果",
          en: "The background blur switch toggles the frosted-glass effect",
          ja: "背景ぼかしの切り替えですりガラス効果がオン／オフできます",
          es: "El interruptor de desenfoque activa y desactiva el efecto de cristal esmerilado",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "圆角滑块会同步改变窗口、卡片与控件的圆角",
          en: "The corner slider resizes windows, cards and controls together",
          ja: "角丸スライダーがウィンドウ、カード、コントロールに同時に反映されます",
          es: "El control de esquinas redondea ventanas, tarjetas y controles a la vez",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "字体缩放现在会放大或缩小整个界面的文字",
          en: "Font scaling now enlarges or shrinks all interface text",
          ja: "フォント拡大縮小が画面全体の文字サイズに反映されます",
          es: "El escalado de fuente amplía o reduce todo el texto de la interfaz",
        },
      },
      {
        kind: "new",
        text: {
          zh: "双击设置项名称即可把该项恢复为默认值",
          en: "Double-clicking an option name restores that option to its default",
          ja: "設定項目の名前をダブルクリックすると初期値に戻ります",
          es: "Hacer doble clic en el nombre de una opción restaura su valor predeterminado",
        },
      },
    ],
  },
  {
    version: "1.2.24",
    date: "2026-11-18",
    title: {
      zh: "更新日志更短，提示文案不再直呼使用者",
      en: "Shorter changelog entries, prompts that do not address the reader",
      ja: "更新履歴を簡潔にし、案内文は読み手に呼びかけない形に",
      es: "Registro de cambios más breve y avisos sin dirigirse al lector",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "关于页的更新日志重写：一条只讲一件事，去掉内部细节",
          en: "The changelog under About is rewritten: one change per line, internal detail dropped",
          ja: "「このアプリについて」の更新履歴を書き直しました。1 項目につき 1 件、内部の詳細は省いています",
          es: "El registro de cambios de Acerca de se reescribió: un cambio por línea, sin detalles internos",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "扫描提示等文案改为陈述句，语气更克制",
          en: "Scan progress and similar prompts now state the situation rather than addressing the reader",
          ja: "スキャン中の案内などを、読み手に呼びかけない言い切りに変更しました",
          es: "Los avisos de escaneo describen la situación sin dirigirse al lector",
        },
      },
    ],
  },
  {
    version: "1.2.23",
    date: "2026-11-18",
    title: {
      zh: "应用内更新现在能真正装上了",
      en: "In-app updates now actually install",
      ja: "アプリ内更新が実際にインストールできるようになりました",
      es: "Las actualizaciones desde la app por fin se instalan",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "点更新后会弹出系统权限确认，点「是」就能装完，不再退出后版本没变",
          en: "Updating now asks for administrator permission: choose Yes and it finishes instead of quitting on the old version",
          ja: "更新時に管理者の許可を求められるようになり、「はい」でインストールが完了します。終了しただけで古いバージョンのまま、ということはなくなります",
          es: "Actualizar ahora pide permiso de administrador: elige Sí y la instalación termina, en vez de cerrarse sin cambios",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "安装失败也会自动重开，不会只剩一个空桌面",
          en: "A failed install restarts the app as well, so the desktop is never left empty",
          ja: "インストールに失敗しても自動で再起動するので、何も残らない状態にはなりません",
          es: "Si la instalación falla, la app también se reinicia: el escritorio nunca queda vacío",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "安装时有进度条，失败会给出错误提示，不再静默退出",
          en: "Installing shows a progress bar and reports errors instead of quitting silently",
          ja: "インストール中は進行状況が表示され、失敗時はエラーも示されます。黙って終了することはありません",
          es: "La instalación muestra una barra de progreso y avisa de los errores en vez de cerrarse en silencio",
        },
      },
    ],
  },
  {
    version: "1.2.22",
    date: "2026-11-17",
    title: {
      zh: "更新不再装重一份，索引升级不再空窗",
      en: "Updates no longer install a duplicate; index upgrades no longer blank search",
      ja: "更新で二重インストールせず、索引更新時も検索が空になりません",
      es: "Las actualizaciones ya no duplican la instalación ni vacían la búsqueda",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "认不出安装方式时改为打开下载页，更新不会再装出第二份",
          en: "When the app cannot tell how it was installed, it now opens the download page instead of risking a second copy",
          ja: "インストール方法を判別できないときはダウンロードページを案内するようになり、二重インストールは起きません",
          es: "Si la app no puede determinar cómo se instaló, ahora abre la página de descarga en lugar de arriesgar una segunda copia",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "升级后不再有几分钟搜不到东西的空档",
          en: "Search no longer goes blank for minutes after an upgrade",
          ja: "アップグレード後に数分間何も検索できない、という空振りがなくなりました",
          es: "La búsqueda ya no queda vacía durante minutos tras una actualización",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "快捷键失灵后两分钟自动恢复，原来要等半小时",
          en: "A dead hotkey recovers in two minutes instead of half an hour",
          ja: "ホットキーが効かなくなっても 2 分で自動復帰します。以前は 30 分かかりました",
          es: "Un atajo que deja de responder se recupera en dos minutos en vez de media hora",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "对话框弹出得慢时，搜索栏也能吸附上去，不用再点一次",
          en: "The search bar still attaches to slow-opening dialogs, with no second click needed",
          ja: "ダイアログの表示が遅くても検索バーが吸着し、もう一度クリックする必要がなくなりました",
          es: "La barra de búsqueda se adhiere también a los diálogos lentos, sin necesidad de volver a hacer clic",
        },
      },
    ],
  },
  {
    version: "1.2.21",
    date: "2026-11-17",
    title: {
      zh: "配色按色相排成一条光谱，小字全面看得清",
      en: "Colour schemes ordered into one spectrum; small text now readable",
      ja: "配色を色相順のスペクトルに並べ、小さい文字も読みやすく",
      es: "Paletas ordenadas en un espectro y texto pequeño legible",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "配色方案按色相顺序排成一条光谱，从雾蓝到天青，挑选时不再跳来跳去",
          en: "The scheme picker now walks the colour wheel in order, from mist blue to azure, so it reads as one spectrum",
          ja: "配色の並びを色相順にまとめ、ミストブルーからアジュールまでひとつのスペクトルとして読めるようになりました",
          es: "El selector de paletas sigue ahora el círculo cromático en orden, del azul niebla al azur, y se lee como un espectro",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "选中行和键帽上的小字看得清了，十六套配色在明暗两态都达标",
          en: "Small labels on selected rows and keycaps are readable now; all sixteen schemes pass in light and dark",
          ja: "選択行やキーキャップの小さい文字が読みやすくなり、16 件套すべてが明暗どちらでも基準を満たします",
          es: "Las etiquetas pequeñas en filas seleccionadas y teclas ya se leen: las dieciséis paletas cumplen en claro y oscuro",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "强调色的标签和链接加深一档，不再发灰难读",
          en: "Accent-coloured labels and links are a step darker, so they no longer look washed out",
          ja: "強調色のラベルとリンクを一段濃くし、薄くて読みにくい状態を解消しました",
          es: "Las etiquetas y enlaces en color de acento son un paso más oscuros y ya no se ven desvaídos",
        },
      },
    ],
  },
  {
    version: "1.2.20",
    date: "2026-11-17",
    title: {
      zh: "服务模式关掉后不再自启，配色精简为 15 套同色系",
      en: "Service mode no longer restarts itself; 15 single-hue schemes",
      ja: "サービスモードが自動再起動しなくなり、配色は同色系 15 件套に",
      es: "El modo servicio ya no se reinicia solo; 15 paletas monocromas",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "「安装为服务」主动退出后不再自己重新启动",
          en: "Quitting with Install as a service no longer brings the app back on its own",
          ja: "「サービスとしてインストール」で終了しても、勝手に起動し直さなくなりました",
          es: "Salir con «Instalar como servicio» ya no hace que la app vuelva a abrirse sola",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "配色精简为 15 套同色系，旧的方案会自动换成最接近的那一套",
          en: "Colours are streamlined to 15 single-hue schemes; an old choice migrates to the closest one",
          ja: "配色を同色系 15 件套に整理しました。以前の選択は最も近い方案に自動で移行します",
          es: "Las paletas se reducen a 15 esquemas monocromos; una elección antigua migra al más cercano",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "「安装为服务」的说明写明了关闭开关就会卸载服务",
          en: "The Install as a service hint now says that turning the switch off uninstalls the service",
          ja: "「サービスとしてインストール」の説明に、スイッチを切るとサービスが削除されることを明記しました",
          es: "La descripción de Instalar como servicio indica que apagar el interruptor desinstala el servicio",
        },
      },
    ],
  },
  {
    version: "1.2.19",
    date: "2026-11-17",
    title: {
      zh: "收藏收成一条，结果按类型分组，界面统一标尺",
      en: "Favorites on one row, grouped results, one type scale everywhere",
      ja: "お気に入りを 1 行に、結果は種類ごとに、UI はひとつの基準へ",
      es: "Favoritos en una fila, resultados agrupados y una sola escala",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "收藏收成一行横向卡片，历史和最近记录不用再往下滚",
          en: "Favorites are now one horizontally scrolling row, so recents and history are visible without scrolling",
          ja: "お気に入りを横スクロールする 1 行のカードにまとめ、履歴までスクロールせずに見えるようになりました",
          es: "Los favoritos pasan a una fila con desplazamiento horizontal, así que recientes e historial se ven sin bajar",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "搜索结果固定按「已安装应用 → 收藏 → 打开过的 → 其它」排列",
          en: "Results are grouped in a fixed order: installed apps, favorites, anything opened before, then the rest",
          ja: "検索結果は「インストール済みアプリ → お気に入り → 過去に開いたもの → その他」の順に固定されました",
          es: "Los resultados se agrupan en un orden fijo: aplicaciones instaladas, favoritos, lo abierto antes y el resto",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "启动器的卡片、页脚和键帽改用中性色，各套配色下都不再花",
          en: "Launcher cards, footer and keycaps are neutral now, so no colour scheme puts five hues on one screen",
          ja: "ランチャーのカード、フッター、キーキャップを中性色に統一し、どの配色でも色が散らばらなくなりました",
          es: "Las tarjetas, el pie y las teclas del lanzador son neutros: ningún esquema mezcla cinco tonos en una pantalla",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "字号、字重、行高统一成一套规范，界面比例更整齐",
          en: "Sizes, weights and line heights now follow one scale, so spacing across the UI lines up",
          ja: "文字サイズ・ウェイト・行高をひとつの基準にまとめ、画面全体のバランスが揃いました",
          es: "Tamaños, pesos y alturas de línea siguen una sola escala, y el conjunto queda alineado",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "设置窗口固定为 1040×720，不再能拖动改大小",
          en: "The settings window is fixed at 1040×720 and can no longer be dragged to resize",
          ja: "設定ウィンドウを 1040×720 に固定し、ドラッグでサイズを変えられなくなりました",
          es: "La ventana de ajustes queda fija en 1040×720 y ya no se puede redimensionar arrastrando",
        },
      },
    ],
  },
  {
    version: "1.2.18",
    date: "2026-11-10",
    title: {
      zh: "搜索结果不再继承管理员权限",
      en: "Results no longer inherit administrator rights",
      ja: "検索結果が管理者権限を引き継がなくなりました",
      es: "Los resultados ya no heredan los permisos de administrador",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "修复：以管理员身份运行 Kestrel 时，从搜索结果打开的程序会继承管理员权限，记事本、浏览器、编辑器全都莫名其妙地以管理员身份启动。默认档改为由一个短命的非提权副本执行打开动作，结果回到普通权限；副本创建失败时回退到原来的调用，最差也只是回到旧行为，不会出现点不开",
          en: "Fixed: when Kestrel ran as administrator, every program opened from the result list inherited the admin token, so Notepad, browsers and editors all started elevated without being asked to. The default mode now hands the open action to a short-lived non-elevated copy, returning results to ordinary rights; if that copy cannot be created the call falls back to the previous path — at worst the old behaviour comes back, never a result that refuses to open",
          ja: "修正：Kestrel を管理者として実行していると、検索結果から開いたプログラムが管理者トークンを引き継ぎ、メモ帳やブラウザ、エディターが意図せず管理者として起動していました。既定のモードでは、開く処理を短命の非昇格コピーに任せて通常権限に戻します。コピーを作成できない場合は従来の呼び出しに戻るため、最悪でも以前の動作に戻るだけで、開けない結果にはなりません",
          es: "Corregido: al ejecutar Kestrel como administrador, todos los programas abiertos desde los resultados heredaban el token de administrador, así que el Bloc de notas, los navegadores y los editores se iniciaban elevados sin pedirlo. El modo predeterminado delega la apertura en una copia efímera sin privilegios y devuelve los resultados a los permisos normales; si esa copia no se puede crear, se vuelve a la llamada anterior: en el peor caso reaparece el comportamiento antiguo, nunca un resultado que no se abre",
        },
      },
      {
        kind: "new",
        text: {
          zh: "新增「常规 › 权限 › 搜索结果的打开权限」三档设置：「普通权限」不继承提权（默认）、「跟随应用」保留原有行为、「始终管理员」让可执行结果每次请求 UAC；文档、链接与商店应用在「始终管理员」下仍按常规方式打开。需要临时提权时，Ctrl+Shift+Enter 或右键菜单的「以管理员身份运行」随时可用",
          en: "A three-way setting now lives in General › Privileges › Privilege for opened results: Normal never inherits elevation (default), Follow Kestrel keeps the previous behaviour, and Always elevated asks for UAC on every executable result — documents, links and Store apps still open normally under it. To elevate a single result, Ctrl+Shift+Enter or Run as administrator in the context menu are always there",
          ja: "「一般 › 権限 › 検索結果を開くときの権限」に 3 段階の設定を追加しました。「通常権限」は昇格を引き継がず（既定）、「Kestrel に従う」は従来の動作を保ち、「常に管理者」は実行ファイルの結果ごとに UAC を要求します。「常に管理者」でもドキュメント、リンク、ストアアプリは通常どおり開きます。1 件だけ昇格したいときは Ctrl+Shift+Enter または右クリックメニューの「管理者として実行」を使えます",
          es: "Nueva opción de tres niveles en General › Permisos › Permisos al abrir resultados: Normal no hereda la elevación (predeterminado), Seguir a Kestrel mantiene el comportamiento anterior y Siempre administrador pide UAC por cada resultado ejecutable; los documentos, enlaces y aplicaciones de la Store siguen abriéndose con normalidad. Para elevar algo puntualmente, Ctrl+Mayús+Intro o Ejecutar como administrador en el menú contextual siguen disponibles",
        },
      },
    ],
  },
  {
    version: "1.2.17",
    date: "2026-11-10",
    title: {
      zh: "暗色程序图标，图案更饱满",
      en: "A dark app icon with a bolder artwork",
      ja: "ダークなアプリアイコン、図柄を大きく",
      es: "Icono oscuro con el dibujo más grande",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "程序图标改用暗色版：可执行文件、窗口、托盘、安装包与快捷方式统一使用深蓝底配亮紫与青色的那一版。全套尺寸（ico 六帧、icns、Windows 磁贴、Android / iOS 图标）都从暗色 SVG 重新生成，README 预览图与图标生成脚本也一并指向暗色源。界面里的品牌图标仍然随明暗主题切换，不跟着固定成暗色",
          en: "The app icon now uses the dark artwork: the executable, windows, tray, installers and shortcuts all show the deep-blue square with the bright violet magnifier and cyan crosshair. Every size (six ico frames, icns, Windows tiles, Android / iOS icons) was regenerated from the dark SVG, and the README preview plus the icon script now point at that source. The in-app logo still follows the light / dark theme rather than being locked to dark",
          ja: "アプリアイコンをダーク版に変更しました。実行ファイル、ウィンドウ、トレイ、インストーラー、ショートカットは、深い青の背景に明るい紫の虫眼鏡とシアンの照準を配した版で統一されます。すべてのサイズ（ico 6 フレーム、icns、Windows タイル、Android / iOS アイコン）をダーク SVG から再生成し、README のプレビューとアイコン生成スクリプトもこのソースを参照します。アプリ内のロゴは従来どおりテーマに追従します",
          es: "El icono de la aplicación pasa a la versión oscura: el ejecutable, las ventanas, la bandeja, los instaladores y los accesos directos muestran el cuadrado azul profundo con la lupa violeta y la mira cian. Todos los tamaños (seis fotogramas ico, icns, mosaicos de Windows, iconos de Android / iOS) se regeneraron desde el SVG oscuro, y la vista previa del README y el script de iconos apuntan a esa fuente. El logotipo interno sigue el tema claro / oscuro en lugar de fijarse en oscuro",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "放大镜图案整体放大到画布的 1.35 倍：圆环、手柄、准星与中心点围绕圆心等比缩放，描边随比例加粗，图案在圆角底板里的占比从约一半提升到约三分之二，小尺寸下更容易认出来。暗色版还把外描边从 3px / 11% 提到 4px / 20%，放在深色任务栏上轮廓不再糊掉。两版 SVG 同步调整，界面品牌图标也使用新比例",
          en: "The magnifier artwork is scaled up 1.35× on the canvas: the ring, handle, crosshair ticks and centre dot grow around the artwork's centre with the stroke widening in proportion, so the drawing fills about two-thirds of the rounded square instead of roughly half and reads more clearly at small sizes. The dark variant also lifts its outer rim from 3px / 11% to 4px / 20%, so it no longer melts into a dark taskbar. Both SVGs changed together, so the in-app logo uses the new proportions too",
          ja: "虫眼鏡の図柄をキャンバス上で 1.35 倍に拡大しました。リング、持ち手、照準の刻み、中心点が図柄の中心を基準に拡大し、線幅も比例して太くなります。角丸の正方形に対して図柄の占有率は約半分から約三分の二に上がり、小さいサイズでも判別しやすくなりました。ダーク版は外周の縁取りも 3px / 11% から 4px / 20% に強め、暗いタスクバー上でも輪郭が残ります。2 つの SVG を同時に調整したため、アプリ内ロゴも新しい比率になります",
          es: "El dibujo de la lupa se amplía 1,35× en el lienzo: el anillo, el mango, las marcas de la mira y el punto central crecen alrededor del centro del dibujo y el trazo se engrosa en proporción, de modo que ocupa unos dos tercios del cuadrado redondeado en lugar de la mitad y se reconoce mejor en tamaños pequeños. La variante oscura sube además el borde exterior de 3px / 11% a 4px / 20%, así que ya no se funde con una barra de tareas oscura. Ambos SVG cambian a la vez, por lo que el logotipo interno también usa las nuevas proporciones",
        },
      },
    ],
  },
  {
    version: "1.2.16",
    date: "2026-11-10",
    title: {
      zh: "配色方案重做：11 套预设，可读性全部达标",
      en: "Colour schemes rebuilt: 11 presets, all readability-checked",
      ja: "配色スキームを作り直し：11 種類のプリセット、すべて読みやすさを検証",
      es: "Esquemas de color rehechos: 11 presets, todos con legibilidad verificada",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "外观不再只改几个按钮颜色：现在提供 11 套完整配色方案，分「跟随主题」「同色系」与「不同色系」三组。同色系 7 套（雾蓝、青瓷、薄荷、暖砂、玫瑰、藤紫、石墨）让背景、文字、描边与强调色共用同一色相；不同色系 3 套（港湾、极光、林间）把窗口底、卡片、交互控件、点缀分别映射到不同色相的界面层。每套都有浅色与深色两版",
          en: "Appearance is no longer just a few recoloured buttons: there are now 11 complete colour schemes in three groups — Follow theme, Monochrome and Multi-hue. The seven monochrome presets (Mist, Celadon, Mint, Sand, Rose, Violet, Graphite) share one hue across backgrounds, text, borders and accents; the three multi-hue presets (Harbour, Aurora, Woodland) map distinct hues onto the window, cards, interactive controls and spot details. Every scheme ships in both light and dark",
          ja: "外観はボタンの色を少し変えるだけではなくなりました。「テーマに従う」「同色系」「異色系」の 3 グループに、計 11 種類の完全な配色スキームを用意しています。同色系 7 種類（ミスト、青磁、ミント、暖砂、ローズ、藤紫、石墨）は背景・文字・枠線・強調色が同じ色相を共有し、異色系 3 種類（港、オーロラ、林間）はウィンドウ背景・カード・操作要素・アクセントにそれぞれ異なる色相を割り当てます。すべてにライト／ダークの 2 版があります",
          es: "La apariencia ya no se limita a cambiar el color de unos botones: ahora hay 11 esquemas completos en tres grupos — Seguir tema, Monocromo y Multitono. Los siete monocromos (Niebla, Celadón, Menta, Arena, Rosa, Violeta, Grafito) comparten un único tono en fondos, texto, bordes y acentos; los tres multitono (Puerto, Aurora, Bosque) asignan tonos distintos a la ventana, las tarjetas, los controles y los detalles. Cada esquema tiene versión clara y oscura",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "旧预设用固定 HSL 明度阶梯把界面全染成同一色相，辅助文字最低只有 2.78:1、白字压在薄荷绿按钮上只有 2.69:1。新版改用感知均匀的 OKLCH 派生整套颜色，并对窗口底、卡片、面板三个背景逐一校验文字对比度后自动钳制；强调色上的文字也按对比度自动选黑或白。「跟随主题」默认态同样拉到这条下限：强调色改为更深的蓝，浅色/深色辅助文字分别调深/调亮",
          en: "The old presets dyed the whole UI with a fixed HSL lightness ramp: faint text fell as low as 2.78:1 and white on the mint accent only 2.69:1. Schemes are now derived in perceptually uniform OKLCH, and text contrast is checked and clamped against the window, card and panel backgrounds; the ink on the accent colour is chosen automatically by contrast. The default Follow-theme palette was raised to the same floor with a deeper accent blue and adjusted faint-text greys in both light and dark",
          ja: "旧プリセットは固定の HSL 明度階調で画面全体を染色していたため、補助文字は最低 2.78:1、ミントの強調色上の白文字は 2.69:1 まで低下していました。新版は知覚的に均一な OKLCH で配色を生成し、ウィンドウ背景・カード・パネルの 3 種を対象に文字コントラストを検証して自動補正します。強調色上の文字色もコントラストで自動選択されます。既定の「テーマに従う」も同じ下限まで引き上げ、強調色を濃い青に、補助文字のグレーを明暗それぞれ調整しました",
          es: "Los presets anteriores teñían toda la interfaz con una escala HSL fija: el texto tenue bajaba a 2,78:1 y el blanco sobre el acento menta a solo 2,69:1. Ahora los esquemas se derivan en OKLCH perceptualmente uniforme, y el contraste del texto se comprueba y ajusta frente a los fondos de ventana, tarjeta y panel; el color del texto sobre el acento se elige automáticamente. El esquema predeterminado también se elevó al mismo mínimo, con un azul más profundo y grises ajustados en claro y oscuro",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "移除了全部自定义颜色功能：主色色板、染色强度滑块、12 项逐槽调色与「自动修正对比度」按钮都不再出现，设置里只挑方案，不会出现难读的组合。旧的 auto / custom / 未知值会按原强调色的色相自动落到最接近的同色系预设，已有配置不会丢失",
          en: "All custom-colour controls were removed: the seed swatches, tint-strength slider, twelve per-slot colour pickers and the auto-fix button are gone. Picking a scheme is the only colour decision, so an unreadable combination cannot be built. Legacy auto / custom / unknown values are migrated to the nearest monochrome preset by the hue of the previous accent, keeping existing settings intact",
          ja: "カスタムカラー機能はすべて削除しました。原色スウォッチ、染色強度スライダー、12 項目の個別カラーピッカー、「コントラスト自動修正」ボタンは表示されません。スキームを選ぶだけなので読みにくい組み合わせは作れません。旧 auto / custom / 未知の値は元の強調色の色相から最も近い同色系プリセットへ自動移行し、既存設定は失われません",
          es: "Se eliminaron todas las opciones de color personalizado: las muestras de color, el deslizador de intensidad, los doce selectores por elemento y el botón de corrección automática. Solo se elige un esquema, así que no se puede crear una combinación ilegible. Los valores antiguos auto / custom / desconocidos se migran al preset monocromo más cercano según el tono del acento anterior, sin perder la configuración",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "设置里的配色方案改成分组缩略图卡片：每张卡用该方案的真实颜色画出迷你窗口（侧栏、卡片、文字层级、按钮）和关键色色带，选中态有描边与勾选；下方是当前方案的大预览和 5 项实测对比度。点选后设置窗口本身立刻变色。另外新增配色对比度自动化测试（642 条断言 / 22 个方案变体）并接入 CI，词典校验器现在也会检查动态传入的方案名",
          en: "The settings page now shows grouped preview cards: each card draws a miniature window (sidebar, card, text levels, button) and a swatch strip using that scheme's real tokens, with a bordered selected state, plus a large preview of the current scheme and five measured contrast ratios. The settings window recolours itself instantly on selection. A new automated contrast test (642 assertions across 22 scheme variants) is wired into CI, and the dictionary checker now covers dynamically supplied scheme names",
          ja: "設定画面の配色スキームはグループ別のプレビューカードになりました。各カードはそのスキームの実際の色でミニウィンドウ（サイドバー、カード、文字階層、ボタン）とキーカラーの帯を描き、選択中は枠とチェックが付きます。下には現在のスキームの大きなプレビューと 5 項目の実測コントラストを表示します。選択すると設定ウィンドウ自身が即座に配色を変えます。さらにコントラスト自動テスト（22 バリエーション・642 アサーション）を CI に追加し、辞書チェッカーは動的に渡されるスキーム名も検証するようになりました",
          es: "En ajustes, los esquemas se muestran como tarjetas agrupadas: cada una dibuja una ventana en miniatura (barra lateral, tarjeta, niveles de texto, botón) y una franja de colores con los tokens reales, con borde y marca de selección; debajo aparecen una vista amplia del esquema activo y cinco ratios de contraste medidos. La ventana de ajustes se recolorea al instante. Se añadió a CI un test automático de contraste (642 aserciones en 22 variantes) y el verificador de diccionario ahora cubre los nombres de esquema pasados dinámicamente",
        },
      },
    ],
  },
  {
    version: "1.2.15",
    date: "2026-11-09",
    title: {
      zh: "全新品牌图标，明暗主题各一版",
      en: "A new brand icon, with light and dark variants",
      ja: "新しいブランドアイコン、ライト／ダークの 2 種類",
      es: "Nuevo icono de marca, con variantes clara y oscura",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "换上了新的品牌图标：圆角方块里是靛紫渐变的放大镜和青色准星。可执行文件、窗口、托盘、安装程序与快捷方式固定使用浅色版；两版 SVG 现作为唯一图标源，全套尺寸（含 ico、icns、Windows 磁贴和各平台图标）都由浅色版一键生成",
          en: "A new brand icon: an indigo magnifier with a cyan crosshair on a rounded square. The executable, windows, tray, installers and shortcuts always use the light artwork. Both SVGs are now the single source of truth, and every size (ico, icns, Windows tiles and mobile icons) is generated from the light one in a single step",
          ja: "新しいブランドアイコンになりました。角丸の正方形に藍紫のグラデーションの虫眼鏡とシアンの照準を配置しています。実行ファイル、ウィンドウ、トレイ、インストーラー、ショートカットは常にライト版を使用します。2 つの SVG が唯一のソースとなり、すべてのサイズ（ico、icns、Windows タイル、モバイル用アイコン）はライト版から一括生成されます",
          es: "Nuevo icono de marca: una lupa índigo con una mira cian sobre un cuadrado redondeado. El ejecutable, las ventanas, la bandeja, los instaladores y los accesos directos usan siempre la versión clara. Los dos SVG son ahora la única fuente y todos los tamaños (ico, icns, iconos de Windows y móviles) se generan a la vez desde la versión clara",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "设置窗口标题栏和「关于」页不再是渐变方块加放大镜字形，而是随当前明暗主题自动选用浅色或深色图标；切换主题时立刻跟随，深色界面上不会再出现一块发亮的白底",
          en: "The settings title bar and the About page no longer show a gradient badge with a magnifier glyph. They now pick the light or dark artwork to match the current theme, switching instantly with it — no bright white square on a dark surface",
          ja: "設定画面のタイトルバーと「バージョン情報」は、グラデーションの四角に虫眼鏡の字形を重ねたものではなくなりました。現在のテーマに合わせてライト／ダークのアイコンを自動で切り替え、深色テーマで白い四角が浮かぶこともありません",
          es: "La barra de título de ajustes y la página Acerca de ya no muestran una insignia degradada con una lupa. Ahora eligen la versión clara u oscura según el tema activo y cambian al instante con él, sin un cuadrado blanco brillando sobre una superficie oscura",
        },
      },
    ],
  },
  {
    version: "1.2.14",
    date: "2026-11-05",
    title: {
      zh: "QS 栏只在真正要选文件夹时出现",
      en: "Quick Switch only appears where a folder is actually being chosen",
      ja: "フォルダーを選ぶ場面だけに QS バーを表示",
      es: "Quick Switch solo aparece cuando se está eligiendo una carpeta",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "重写了判定逻辑：以前只要对话框里有一个输入框看起来像文件夹路径，就会吸附 QS 栏，于是软件卸载界面、设置页等地方频繁误弹。现在必须有明确的「选择文件夹」证据（窗口标题、浏览按钮或已知压缩/文件管理器），安装、卸载、向导类窗口一律排除",
          en: "Rewrote the detection rule. Previously any dialog with a field that looked like a folder path got a Quick Switch, so uninstallers and settings pages kept showing one by mistake. An app dialog now needs positive evidence of a folder choice (title, browse button, or a known archive/file manager), and installers, uninstallers and wizards are excluded outright",
          ja: "判定ロジックを作り直しました。以前はフォルダーのパスに見える入力欄が 1 つあるだけで QS バーが付き、アンインストール画面や設定画面に頻繁に誤表示されていました。今は「フォルダー選択」の明確な根拠（タイトル・参照ボタン・既知のアーカイブ/ファイルマネージャー）が必要で、インストーラー、アンインストーラー、ウィザードは除外されます",
          es: "Se reescribió la regla de detección. Antes, cualquier diálogo con un campo parecido a una ruta de carpeta mostraba Quick Switch, por lo que aparecía por error en desinstaladores y páginas de ajustes. Ahora un diálogo propio de la app necesita una evidencia clara de elección de carpeta (título, botón Examinar o un gestor conocido), y los instaladores, desinstaladores y asistentes quedan excluidos",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "只读输入框（只显示安装位置、保存位置）不再被当成可写入的路径框；下载链接、多字段表单仍然排除。系统打开/保存对话框、7-Zip / WinRAR 的「解压到 / 复制到」照常可用",
          en: "Read-only fields that only display an install or save location are no longer treated as writable path boxes; download links and multi-field forms stay excluded. System Open/Save dialogs and 7-Zip / WinRAR extract and copy dialogs still work as before",
          ja: "インストール先や保存先を表示するだけの読み取り専用欄は、書き込み可能なパス欄として扱われません。ダウンロードリンクや入力欄の多いフォームも引き続き除外します。システムの開く/保存ダイアログ、7-Zip / WinRAR の「展開先 / コピー先」は従来どおり使えます",
          es: "Los campos de solo lectura que muestran una ubicación de instalación o guardado ya no se confunden con campos de ruta editables; los enlaces de descarga y los formularios con muchos campos siguen excluidos. Los diálogos del sistema y los de extraer/copiar de 7-Zip y WinRAR siguen funcionando igual",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "自动吸附变严格后留了手动通道：万一某个软件的文件夹对话框没被自动识别，在它里面按 Ctrl+G 仍可主动唤起 QS 栏（卸载向导、下载表单、只读输入框依然拒绝）",
          en: "The stricter auto-attach keeps a manual escape hatch: if an app's folder dialog is not recognised automatically, press Ctrl+G inside it to summon Quick Switch explicitly. Uninstall wizards, download forms and read-only fields are still refused",
          ja: "自動表示を厳しくした代わりに手動操作を残しました。フォルダーダイアログが自動認識されない場合でも、その中で Ctrl+G を押せば QS バーを呼び出せます（アンインストール画面、ダウンロードフォーム、読み取り専用欄は引き続き除外）",
          es: "El pegado automático más estricto conserva una vía manual: si el diálogo de carpetas de una app no se reconoce, pulsa Ctrl+G dentro de él para abrir Quick Switch explícitamente. Los asistentes de desinstalación, formularios de descarga y campos de solo lectura siguen excluidos",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "同时打开多个文件对话框时，QS 栏跟随当前正在操作的那一个：切换对话框只是平滑移动，不重置输入、不抢焦点；其中某个对话框关闭或隐藏后，会自动交给仍打开的那个，而不是跟着一起消失。每个对话框各自记住手动关闭的状态；从资源管理器带回来的自动跳转也不会被顺手点开的另一个对话框消耗掉",
          en: "With several file dialogs open, Quick Switch follows the one in use: switching dialogs just moves the box smoothly, without clearing typed input or stealing focus. When one dialog closes or hides, the box is handed to another one that is still open instead of disappearing. Each dialog remembers its own manual dismissal, and an Explorer round trip is no longer consumed by a dialog that was only clicked past",
          ja: "複数のファイルダイアログを開いている場合、QS バーは操作中のダイアログに追従します。切り替えても位置を滑らかに動かすだけで、入力内容は消えずフォーカスも奪いません。1 つ閉じたり隠したりしても、開いている別のダイアログに引き継がれ、消えてしまいません。手動で閉じた状態はダイアログごとに記憶され、エクスプローラーで訪れたフォルダーへの自動ジャンプも、通りすがりにクリックした別のダイアログに消費されません",
          es: "Con varios diálogos de archivo abiertos, Quick Switch ahora atiende al que se está usando: al cambiar de diálogo la caja solo se desplaza, sin borrar lo escrito ni robar el foco. Si un diálogo se cierra u oculta, la caja pasa a otro que siga abierto en vez de desaparecer. Cada diálogo recuerda su propio cierre manual, y la visita al Explorador ya no la consume un diálogo en el que solo se hizo clic de pasada",
        },
      },
    ],
  },
  {
    version: "1.2.13",
    date: "2026-11-04",
    title: {
      zh: "更新可以直接挑镜像，仅下载回到「下载」文件夹",
      en: "Pick a mirror in the update panel; downloads land in Downloads",
      ja: "更新画面でミラーを選択、ダウンロードは「ダウンロード」フォルダーへ",
      es: "Elige el espejo al actualizar; las descargas van a Descargas",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "发现新版本时，更新面板多了一个镜像下拉框：官方直连、三个内置加速镜像，以及自定义前缀。「更新」和「仅下载」都用当前选中的镜像，选择会写回设置；设置页的镜像选择也从一排按钮改成同款下拉，测速结果仍然显示",
          en: "The update panel now has a mirror drop-down: direct GitHub, three built-in accelerators, and a custom prefix. Both Update and Download only use the selected one, and the choice is saved back to settings. The settings page uses the same drop-down and still shows the speed-test results",
          ja: "更新パネルにミラーのドロップダウンを追加しました（直接接続・3 つの加速ミラー・カスタム接頭辞）。「更新」と「ダウンロードのみ」は選択中のミラーを使い、選択は設定に保存されます。設定画面も同じドロップダウンになり、速度測定の結果もそのまま表示されます",
          es: "El panel de actualización tiene ahora un desplegable de espejos: acceso directo, tres aceleradores integrados y un prefijo personalizado. Actualizar y Solo descargar usan el elegido, y la elección se guarda en los ajustes. La página de ajustes usa el mismo desplegable y sigue mostrando los resultados de la prueba de velocidad",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "「仅下载」现在把安装包存到系统的「下载」文件夹（跟随资源管理器里改过的下载位置），不再是藏在 AppData 里的临时目录。完成后显示保存路径，并给出「立即安装」和「打开所在文件夹」；重复下载同名文件会自动加 (1)，不会覆盖之前那份",
          en: "Download only now saves the installer to the real Downloads folder (including a location redirected in Explorer), not a hidden AppData folder. When it finishes, the path appears with an Install now button and Show in folder. Downloading the same release twice appends (1) instead of overwriting the earlier file",
          ja: "「ダウンロードのみ」は、AppData の隠しフォルダーではなくシステムの「ダウンロード」フォルダー（エクスプローラーで移動した場合もその場所）に保存するようになりました。完了後は保存先、「今すぐインストール」「フォルダーを開く」を表示します。同じファイル名は上書きせず (1) を付けます",
          es: "Solo descargar guarda el instalador en la carpeta Descargas real (incluida una ubicación redirigida en el Explorador), no en una carpeta oculta de AppData. Al terminar muestra la ruta, Instalar ahora y Mostrar en la carpeta. Descargar dos veces lo mismo añade (1) en lugar de sobrescribir",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复 QS 栏出现在不该出现的地方：IDM 的「下载文件信息」这类对话框里有一个「保存到」文件夹路径，被误当成「请选择文件夹」。现在输入框很多的表单、含下载链接的对话框、以及下载管理器自己的窗口都不再触发；它们打开的系统文件对话框仍然照常吸附",
          en: "Quick Switch no longer appears where it does not belong. IDM's download-information dialog shows the folder a file will be saved to, which the folder-field rule mistook for a folder picker. Forms with many input fields, dialogs containing a download link, and download-manager windows are now skipped — while the real system file dialogs they open still attach as before",
          ja: "不要な場所に QS バーが出る問題を修正しました。IDM の「ダウンロードファイル情報」にある保存先フォルダーを、フォルダー選択欄と誤認していました。入力欄の多いフォーム、ダウンロードリンクを含むダイアログ、ダウンロードマネージャー自身のウィンドウは除外されますが、そこから開くシステムのファイルダイアログには今までどおり表示されます",
          es: "Quick Switch ya no aparece donde no debe. El diálogo de información de descarga de IDM muestra la carpeta de destino y la regla del campo de carpeta lo confundía con un selector. Ahora se descartan los formularios con muchos campos, los diálogos con un enlace de descarga y las ventanas propias del gestor; los diálogos de archivo del sistema que abren siguen funcionando igual",
        },
      },
    ],
  },
  {
    version: "1.2.12",
    date: "2026-11-04",
    title: {
      zh: "设置里的应用图标几乎是立刻就出来了",
      en: "App icons in settings show up almost immediately",
      ja: "設定のアプリアイコンがほぼすぐに表示されます",
      es: "Los iconos de las aplicaciones en los ajustes aparecen casi al instante",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "图标现在并行提取。系统每要一个图标就做一次应答，本机实测单个约 20 毫秒（应用商店的应用约 40 毫秒），236 个应用排队做下来要 5.3 秒；分到多个核心上只要约 0.6 秒",
          en: "Icons are extracted in parallel now. The shell answers one icon per call at ~20 ms each (~40 ms for a Store app), so 236 apps took 5.3 s in a queue; spread over the cores it takes about 0.6 s",
          ja: "アイコンの取得を並列化しました。シェルは 1 回の呼び出しにつき 1 つしか返さず、1 個あたり約 20 ミリ秒（ストアアプリは約 40 ミリ秒）かかるため、236 個を順番に処理すると 5.3 秒かかっていました。コアに分散すると約 0.6 秒です",
          es: "Los iconos se extraen en paralelo. El shell responde de uno en uno a ~20 ms cada uno (~40 ms para una aplicación de la Store), así que 236 aplicaciones tardaban 5,3 s en cola; repartido entre los núcleos tarda unos 0,6 s",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "图标分批返回，先到先显示。以前是整个列表一次性要，最后一个图标没出来之前，所有格子都停在占位符上——看起来像卡住了",
          en: "Icons come back in small batches and appear as they arrive. The whole list used to be requested in one go, so every tile sat on its placeholder until the very last icon had been extracted — it looked stuck",
          ja: "アイコンは小さなまとまりで返り、届いた順に表示されます。以前は一覧をまとめて要求していたため、最後の 1 個が取れるまで全部のタイルがプレースホルダーのままで、止まっているように見えていました",
          es: "Los iconos llegan en pequeños lotes y aparecen según llegan. Antes se pedía la lista completa de una vez, así que todas las casillas se quedaban en el marcador de posición hasta el último icono: parecía colgado",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "顺带修掉两个会留下空白格的问题：一是并发首次提取时有几个图标会失败（重试都能成功），失败结果却会被缓存，那个格子就整场都是空白；二是列表只给前 150 个取图标，应用多于 150 个时后面的永远是灰图标",
          en: "Two bugs that left tiles blank are gone: a concurrent first pass could lose a few icons (all of which succeed on retry) and the failure was cached, so that tile stayed blank for the rest of the session; and only the first 150 apps were asked for icons, leaving everything past 150 on the grey glyph forever",
          ja: "空白のタイルが残る 2 つの不具合も直しました。1 つは、並列の初回取得で数個のアイコンが失敗することがあり（再試行すれば成功します）、その失敗がキャッシュされて以降ずっと空白のままになっていたこと。もう 1 つは、最初の 150 個分しかアイコンを要求しておらず、151 個目以降が永久に灰色のままであったことです",
          es: "También se corrigieron dos fallos que dejaban casillas en blanco: una primera pasada concurrente podía perder algunos iconos (todos se obtienen al reintentar) y el fallo se guardaba en caché, dejando esa casilla vacía el resto de la sesión; y solo se pedían iconos para las primeras 150 aplicaciones, así que a partir de esa cifra se quedaban con el glifo gris para siempre",
        },
      },
    ],
  },
  {
    version: "1.2.11",
    date: "2026-11-04",
    title: {
      zh: "点开搜索结果不再空等一秒半",
      en: "Opening a result no longer costs a second and a half of waiting",
      ja: "検索結果を開くときに 1.5 秒待たされなくなりました",
      es: "Abrir un resultado ya no cuesta segundo y medio de espera",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "点击搜索结果后，搜索栏先立刻收起，再把路径交给系统。以前顺序是反的——先等系统把程序拉起来、再收窗口，而系统并不快：本机实测，启动 exe 约 70 毫秒，打开网址约 120 毫秒，「在资源管理器中显示」约 460 毫秒，打开一个文件夹要 1.6 秒（Explorer 通过 DDE 应答）。点文件夹时，搜索栏就是在屏幕上干等了一秒半",
          en: "A click now takes the search bar off the screen first and hands the path to the shell afterwards. It used to be the other way round — wait for the shell to bring the program up, then hide — and the shell is not quick: measured here, an .exe takes ~70 ms, a URL ~120 ms, \"show in Explorer\" ~460 ms and opening a folder a full 1.6 s (Explorer answers over DDE). Clicking a folder meant the bar sat there for a second and a half doing nothing",
          ja: "検索結果をクリックすると、まず検索バーが即座に引っ込み、そのあとでパスをシェルに渡すようになりました。以前は逆で、シェルがプログラムを起動するのを待ってからウィンドウを閉じていました。シェルは速くありません。実測では exe の起動に約 70 ミリ秒、URL で約 120 ミリ秒、「エクスプローラーで表示」で約 460 ミリ秒、フォルダーを開くには 1.6 秒かかります（Explorer が DDE で応答するため）。フォルダーをクリックすると、検索バーは 1.5 秒間そのまま画面に残っていました",
          es: "Ahora, al hacer clic, la barra de búsqueda desaparece primero y después se entrega la ruta al shell. Antes era al revés: se esperaba a que el shell abriera el programa y luego se ocultaba, y el shell no es rápido. Medido en este equipo, un .exe tarda unos 70 ms, una URL unos 120 ms, «mostrar en el Explorador» unos 460 ms y abrir una carpeta 1,6 s completos (el Explorador responde por DDE). Al hacer clic en una carpeta, la barra se quedaba en pantalla segundo y medio sin hacer nada",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "打开动作也挪出了命令线程。以前它占着那个线程，那一秒半里连再次按热键唤出、打开设置都要排队",
          en: "The launch itself also moved off the command thread. It used to hold that thread for the whole wait, so summoning the launcher again or opening settings queued up behind it",
          ja: "起動処理もコマンドスレッドの外に出しました。以前はその待ち時間ずっとスレッドを占有していたため、その間にホットキーで呼び出したり設定を開いたりしても順番待ちになっていました",
          es: "La apertura también salió del hilo de comandos. Antes lo ocupaba durante toda la espera, así que volver a invocar el buscador o abrir los ajustes se quedaba en cola detrás",
        },
      },
      {
        kind: "new",
        text: {
          zh: "「以管理员身份运行」不再只对应用列表里的程序生效：任何能被提权的文件都有这一项了（exe、com、bat、cmd、msi、cpl、msc、ps1、vbs/jse/wsf、reg、lnk），位置也从第三项挪到「打开」下面的第二项",
          en: "\"Run as administrator\" is no longer limited to programs from the app list: any file the shell can elevate offers it now (.exe, .com, .bat, .cmd, .msi, .cpl, .msc, .ps1, .vbs/.jse/.wsf, .reg, .lnk). It also moved up from third place to right below \"Open\"",
          ja: "「管理者として実行」がアプリ一覧のプログラムだけではなくなりました。昇格できるファイルなら何でも表示されます（exe、com、bat、cmd、msi、cpl、msc、ps1、vbs/jse/wsf、reg、lnk）。位置も 3 番目から「開く」のすぐ下の 2 番目に移しました",
          es: "«Ejecutar como administrador» ya no se limita a los programas de la lista de aplicaciones: ahora aparece en cualquier archivo que el shell pueda elevar (.exe, .com, .bat, .cmd, .msi, .cpl, .msc, .ps1, .vbs/.jse/.wsf, .reg, .lnk). Además pasó del tercer puesto a justo debajo de «Abrir»",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "Ctrl+Shift+Enter 现在真的以管理员身份运行了。菜单上一直标着这个快捷键，但代码里从没实现过，按下去执行的其实是「打开方式」",
          en: "Ctrl+Shift+Enter really runs as administrator now. The menu has always advertised that shortcut, but it was never wired up — pressing it opened the \"Open with\" picker instead",
          ja: "Ctrl+Shift+Enter が実際に管理者として実行するようになりました。メニューには以前からこのショートカットが書かれていましたが、実装されておらず、押すと「プログラムから開く」が動いていました",
          es: "Ctrl+Mayús+Intro ahora sí ejecuta como administrador. El menú siempre mostró ese atajo, pero nunca estuvo implementado: al pulsarlo se abría «Abrir con»",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "先收窗口再启动程序，会有新程序开在后台的风险（不是前台进程就没有置顶权）。现在启动前显式把前台权限转交给马上要运行的程序",
          en: "Hiding before launching risks the new program opening behind everything (a process that is not in the foreground cannot raise its window). The launcher now explicitly passes the foreground right to the program it is about to start",
          ja: "先にウィンドウを隠してから起動すると、新しいプログラムが背面に開いてしまう恐れがあります（前面のプロセスでないとウィンドウを最前面に出せません）。起動直前に、前面に出る権利をこれから動くプログラムへ明示的に渡すようにしました",
          es: "Ocultar la ventana antes de lanzar el programa puede hacer que la nueva ventana aparezca detrás de todo (un proceso que no está en primer plano no puede elevar su ventana). Ahora el buscador cede explícitamente ese derecho al programa que va a iniciar",
        },
      },
    ],
  },
  {
    version: "1.2.10",
    date: "2026-11-02",
    title: {
      zh: "索引占用的内存少了一半以上",
      en: "The index takes less than half the memory it used to",
      ja: "インデックスのメモリ使用量が半分以下になりました",
      es: "El índice ocupa menos de la mitad de memoria que antes",
    },
    items: [
      {
        kind: "improve",
        text: {
          zh: "每条索引记录以前把同一份东西存了两遍到三遍：完整路径在记录里存一份、在路径索引表里又存一份；父目录单独存一份，而它本来就是路径的前半段；文件名的小写副本对本来就全小写的文件名也照存不误。三处都去掉了——路径只留一份，两张表共用；父目录改成用到时从路径里现切；小写副本只在真和原名不同时才留。71.5 万个文件，主进程内存从 718 MB 降到 320 MB",
          en: "Every index entry used to store the same thing two or three times: the full path once in the entry and again as the lookup-table key, the parent folder as its own copy even though it is just the first half of the path, and a lowercased name even for names that were already lowercase. All three are gone — the path is stored once and shared by both tables, the parent folder is sliced off the path when needed, and the lowercase copy only exists when it actually differs. For 715k files that takes the main process from 718 MB down to 320 MB",
          ja: "インデックスの各項目が同じ内容を 2〜3 回保存していました。完全なパスを項目内と検索テーブルのキーに二重保存し、パスの前半そのものである親フォルダーを別途保存し、もともと小文字だけの名前にも小文字コピーを持っていました。3 つとも廃止しました。パスは 1 回だけ保存して両方の表で共有し、親フォルダーは必要時にパスから切り出し、小文字コピーは実際に異なる場合のみ保持します。71.5 万ファイルで、メインプロセスのメモリが 718 MB から 320 MB になりました",
          es: "Cada entrada del índice guardaba lo mismo dos o tres veces: la ruta completa una vez en la entrada y otra como clave de la tabla de búsqueda, la carpeta padre como copia propia aunque es solo la primera mitad de la ruta, y un nombre en minúsculas incluso para nombres que ya lo estaban. Las tres se han eliminado: la ruta se guarda una vez y la comparten ambas tablas, la carpeta padre se recorta de la ruta cuando hace falta y la copia en minúsculas solo existe si realmente difiere. Con 715 mil archivos, el proceso principal pasa de 718 MB a 320 MB",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "保存索引以前要把整份索引复制一遍再压缩，中途瞬间多占四百多 MB；读取时又先把解压出来的两百多 MB 整个摊在内存里再解析。现在保存是一边序列化一边压缩、读取是一边解压一边解析，中间不再有大块缓冲",
          en: "Saving the index used to copy the whole thing before compressing it, spiking memory by over 400 MB, and loading first unpacked the entire 200-plus MB payload before parsing it. Saving now compresses while it serialises, and loading parses while it decompresses, so neither step needs a large buffer in between",
          ja: "インデックスの保存時に全体を複製してから圧縮していたため、一時的に 400 MB 以上を余分に使っていました。読み込み時も、解凍した 200 MB 超を丸ごとメモリに広げてから解析していました。現在は保存はシリアライズしながら圧縮し、読み込みは解凍しながら解析するため、途中に大きなバッファを取りません",
          es: "Guardar el índice copiaba todo antes de comprimirlo, con un pico de más de 400 MB, y al cargarlo se descomprimían los más de 200 MB completos antes de analizarlos. Ahora se comprime mientras se serializa y se analiza mientras se descomprime, sin búferes grandes por medio",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "索引文件本身也小了，18.8 MB 变成 16.4 MB。另外升级后第一次启动会重建一次索引（约一分钟），期间搜索会提示正在建立索引；这次格式变了，只此一次",
          en: "The index file itself got smaller too, from 18.8 MB to 16.4 MB. Upgrading also rebuilds the index once on first launch (about a minute), with search showing the indexing hint meanwhile — the format changed this once",
          ja: "インデックス ファイル自体も 18.8 MB から 16.4 MB に小さくなりました。また、アップグレード後の初回起動時に一度だけインデックスを再構築します（約 1 分）。その間は検索にインデックス作成中の表示が出ます。形式が変わったのは今回だけです",
          es: "El archivo del índice también es más pequeño: de 18,8 MB a 16,4 MB. Además, tras actualizar se reconstruye una vez en el primer arranque (alrededor de un minuto), y mientras tanto la búsqueda muestra el aviso de indexación; el formato cambió solo esta vez",
        },
      },
    ],
  },
  {
    version: "1.2.9",
    date: "2026-11-02",
    title: {
      zh: "QS 栏和全局搜索栏可以互相接替，不再互相顶掉",
      en: "Quick Switch and the launcher hand the window back and forth",
      ja: "クイックスイッチとランチャーがウィンドウを譲り合うようになりました",
      es: "Quick Switch y el lanzador se ceden la ventana en lugar de anularse",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "对话框开着 QS 栏时去用全局搜索栏，QS 会话以前会被直接结束，回到对话框就再也回不来。现在两个会话共用一个窗口：搜索栏出现时 QS 只是让位，关掉搜索栏 QS 栏就回到原对话框",
          en: "Using the global search bar while a Quick Switch box was attached used to end the Quick Switch session outright, so returning to the dialog never brought it back. The two sessions now share the window: the launcher only takes it over, and closing the launcher puts the box back under the same dialog",
          ja: "クイックスイッチ表示中にグローバル検索バーを使うとセッションが終了してしまい、ダイアログに戻っても復活しませんでした。2 つのセッションがウィンドウを共有するようになり、検索バーを閉じると元のダイアログに戻ります",
          es: "Usar la barra de búsqueda global con un cuadro de Quick Switch adjunto terminaba la sesión, así que al volver al diálogo ya no reaparecía. Ahora ambas sesiones comparten la ventana: el lanzador solo la ocupa y, al cerrarlo, el cuadro vuelve bajo el mismo diálogo",
        },
      },
      {
        kind: "new",
        text: {
          zh: "7-Zip 这类「只给一个文件夹输入框」的对话框也能吸附 QS 栏了：解压到、复制到、移动到都能直接选目标文件夹。识别靠输入框里装的是文件夹还是文件名，所以「压缩文件名」这种框不会被误判",
          en: "Dialogs that ask for a folder with nothing but a text field are now supported too — 7-Zip's \"extract to\", \"copy to\" and \"move to\" boxes all accept a destination folder. Recognition is based on whether the field holds a folder or a file name, so an \"archive name\" box is never mistaken for one",
          ja: "フォルダーを 1 つの入力欄だけで尋ねるダイアログにも対応しました。7-Zip の「展開先」「コピー先」「移動先」で保存先フォルダーを選べます。判定は入力欄がフォルダーかファイル名かで行うため、「圧縮ファイル名」を誤認しません",
          es: "Los diálogos que piden una carpeta con solo un campo de texto ya se admiten: las cajas «extraer en», «copiar en» y «mover a» de 7-Zip aceptan la carpeta de destino. La detección mira si el campo contiene una carpeta o un nombre de archivo, así que «nombre del archivo» nunca se confunde",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "升级到新版本后仍然提示「检测到新版本」的问题修好了：那条记录存在浏览器本地，以前不看当前版本号，装完新版本也照样显示；现在只要发现它不比正在运行的版本新就直接清掉",
          en: "The \"new version found\" banner no longer survives the upgrade: the record lives in local storage and was never compared against the running build, so installing the new version kept showing it. It is now dropped as soon as it is not newer than what is running",
          ja: "新しいバージョンに更新しても「新しいバージョンがあります」と表示され続ける問題を修正しました。記録はローカル保存で、実行中のバージョンと比較していなかったためです。今は新しくない記録は即座に破棄されます",
          es: "El aviso de «nueva versión encontrada» ya no sobrevive a la actualización: el registro se guardaba localmente y nunca se comparaba con la versión en ejecución. Ahora se descarta en cuanto deja de ser más reciente",
        },
      },
    ],
  },
  {
    version: "1.2.8",
    date: "2026-11-02",
    title: {
      zh: "刚装好的软件立刻就能搜到",
      en: "Newly installed programs are searchable right away",
      ja: "インストールしたばかりのアプリがすぐ検索できます",
      es: "Los programas recién instalados se encuentran al instante",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "应用列表以前只在启动时扫描一次，装完软件必须重启 Kestrel 才搜得到。现在开始菜单和桌面是常驻监听的，安装完成后一两秒内就能搜到，不用重启",
          en: "The app list used to be scanned once at startup, so a program installed afterwards stayed invisible until Kestrel was restarted. The Start Menu and both desktops are now watched continuously: a new shortcut becomes searchable within a second or two, no restart needed",
          ja: "アプリ一覧は起動時に一度だけスキャンされていたため、後からインストールしたアプリは Kestrel を再起動するまで検索できませんでした。スタート メニューとデスクトップを常時監視するようになり、インストールから 1〜2 秒で検索できます",
          es: "La lista de aplicaciones se escaneaba una sola vez al arrancar, así que un programa instalado después no aparecía hasta reiniciar Kestrel. Ahora se vigilan el menú Inicio y ambos escritorios: un acceso nuevo se puede buscar en uno o dos segundos, sin reiniciar",
        },
      },
      {
        kind: "new",
        text: {
          zh: "支持 Microsoft Store 应用：记事本、计算器、设置、终端、画图、照片、截图工具等 30 多个以前完全搜不到的商店应用，现在都能搜到并直接启动，图标也是真实的",
          en: "Microsoft Store apps are supported: Notepad, Calculator, Settings, Terminal, Paint, Photos, Snipping Tool and the other 30-odd Store apps that used to be entirely absent can now be found and launched, with their real icons",
          ja: "Microsoft Store アプリに対応しました。メモ帳、電卓、設定、ターミナル、ペイント、フォト、切り取りツールなど、以前はまったく検索できなかった 30 以上のストア アプリを検索して起動できます。アイコンも本物です",
          es: "Se admiten aplicaciones de Microsoft Store: Notepad, Calculadora, Configuración, Terminal, Paint, Fotos, Recortes y las más de 30 aplicaciones de la Store que antes no aparecían ahora se encuentran y se abren, con sus iconos reales",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "公共桌面（`%PUBLIC%\\Desktop`）以前没有被扫描。只在公共桌面放图标的程序，无论重启多少次都搜不到",
          en: "The all-users desktop (`%PUBLIC%\\Desktop`) was never scanned. A program that only put its shortcut there could not be found however often the app restarted",
          ja: "共有デスクトップ（`%PUBLIC%\\Desktop`）がスキャン対象外でした。そこにしかショートカットを置かないアプリは、何度再起動しても検索できませんでした",
          es: "El escritorio de todos los usuarios (`%PUBLIC%\\Desktop`) no se escaneaba. Un programa que solo dejaba ahí su acceso directo no se encontraba por muchas veces que se reiniciara la app",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "打开搜索栏时，如果距上次扫描已超过 10 秒，会顺手在后台补扫一次——即使文件系统通知漏掉了，也不会出现「明明装了却搜不到」",
          en: "Opening the search box rescans in the background when the list is more than ten seconds old, so even a missed filesystem notification cannot leave an installed program unsearchable",
          ja: "検索バーを開いたとき、前回のスキャンから 10 秒以上経っていればバックグラウンドで再スキャンします。ファイル システム通知を取りこぼしても「入れたのに出てこない」ことはありません",
          es: "Al abrir el buscador se vuelve a escanear en segundo plano si la lista tiene más de diez segundos, de modo que ni siquiera una notificación perdida deja un programa sin encontrar",
        },
      },
    ],
  },
  {
    version: "1.2.7",
    date: "2026-11-01",
    title: {
      zh: "修复更新下载失败：不支持的协议",
      en: "Fixes update downloads failing with an unsupported-protocol error",
      ja: "更新のダウンロードが「サポートされていないプロトコル」で失敗する問題を修正",
      es: "Corrige los fallos de descarga de la actualización por protocolo no admitido",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "默认「官方直连」时下载地址被拼成 `/https://github.com/...`，导致 1.2.0 之后的版本点下载一律失败并提示「不支持的协议」。空前缀现在会被正确理解为「不加速」，而不是一个 `/`",
          en: "With the default «direct» route the download URL was built as `/https://github.com/...`, so every download since 1.2.0 failed with an unsupported-protocol error. An empty prefix now means «no mirror» instead of turning into a slash",
          ja: "既定の「公式直結」ではダウンロード URL が `/https://github.com/...` になってしまい、1.2.0 以降はダウンロードが必ず「サポートされていないプロトコル」で失敗していました。空のプレフィックスは `/` ではなく「ミラーなし」として扱われます",
          es: "Con la ruta «directa» predeterminada la URL se construía como `/https://github.com/...`, así que toda descarga desde 1.2.0 fallaba con un error de protocolo no admitido. Un prefijo vacío ahora significa «sin espejo» en lugar de convertirse en una barra",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "自定义镜像如果只填了域名（缺 `https://`）或填了不合法的内容，不再拼出非法地址，而是自动补全或回退到官方直连",
          en: "A custom mirror typed without `https://`, or with something that is not a URL at all, no longer produces an unusable address: the scheme is filled in, or the download falls back to the direct route",
          ja: "カスタム ミラーに `https://` のないドメインや URL でない文字列を入力しても、不正なアドレスを作らず、スキームを補完するか公式直結に戻ります",
          es: "Un espejo personalizado escrito sin `https://`, o con algo que no es una URL, ya no genera una dirección inservible: se completa el esquema o se vuelve a la ruta directa",
        },
      },
    ],
  },
  {
    version: "1.2.6",
    date: "2026-11-01",
    title: {
      zh: "同一时间只允许运行一个实例",
      en: "Only one copy runs at a time",
      ja: "同時に起動できるのは 1 つだけ",
      es: "Solo se ejecuta una copia a la vez",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "同时启动多个副本时可能留下两个实例。守卫现在在任何窗口创建之前就获取，抢不到的副本直接退出——不会再有 WebView2 配置冲突导致的崩溃弹窗",
          en: "Launching several copies at once could leave two instances running. The guard is now taken before any window exists, so the copy that loses simply exits — no more crash dialog from a WebView2 profile conflict",
          ja: "同時に複数のコピーを起動すると 2 つのインスタンスが残ることがありました。ガードはウィンドウを作る前に取得するようになり、取れなかったコピーはそのまま終了します。WebView2 のプロファイル競合によるクラッシュ ダイアログはもう出ません",
          es: "Lanzar varias copias a la vez podía dejar dos instancias en marcha. La guarda se toma ahora antes de crear ninguna ventana, así que la copia que pierde simplemente sale: se acabó el diálogo de error por conflicto de perfil de WebView2",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "已经开着的时候再点一次图标，会正常弹出搜索栏。以前在启动的头一两秒内点，是完全没有反应的",
          en: "Clicking the icon again while it is already open now brings up the search box. Before, clicking during the first second or two of startup did nothing at all",
          ja: "起動済みのときにもう一度アイコンを押すと、検索バーがちゃんと表示されます。以前は起動直後の 1〜2 秒に押しても何も起きませんでした",
          es: "Volver a pulsar el icono con la app ya abierta ahora muestra el buscador. Antes, pulsar durante el primer segundo o dos del arranque no hacía absolutamente nada",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "`--no-single-instance` 不再是通用绕过开关，只对「以管理员身份重启」这一次交接有效",
          en: "`--no-single-instance` is no longer a general bypass; it only applies to the hand-off when restarting as administrator",
          ja: "`--no-single-instance` は汎用のバイパスではなくなり、「管理者として再起動」の引き継ぎ時だけ有効になります",
          es: "`--no-single-instance` ya no es un atajo universal: solo se aplica al traspaso al reiniciar como administrador",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "单实例按登录会话隔离：同一台电脑上两个用户各自登录，可以各开一份",
          en: "The lock is per sign-in session, so two users logged in on the same PC can each run their own copy",
          ja: "単一インスタンスはログオン セッション単位です。同じ PC に 2 人がログオンしていれば、それぞれ 1 つずつ起動できます",
          es: "El bloqueo es por sesión de inicio, así que dos usuarios con sesión abierta en el mismo PC pueden tener cada uno su copia",
        },
      },
    ],
  },
  {
    version: "1.2.5",
    date: "2026-11-01",
    title: {
      zh: "QS 栏进入应用自己的选文件夹对话框，并在文件夹树里直接跳转",
      en: "The Quick Switch now works in an app's own folder dialog, jumping inside its folder tree",
      ja: "QS バーがアプリ独自のフォルダー選択ダイアログでも使え、フォルダーツリー内を直接移動します",
      es: "El Quick Switch ya funciona en el diálogo de carpetas de otras apps y salta dentro de su árbol de carpetas",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "WinRAR「解压路径和选项」这类对话框现在也会弹出 QS 栏。选中文件夹后是**在树里选中那个节点**，路径框由对话框自己同步，不再往输入框里填字符串",
          en: "Dialogs like WinRAR's «extract path and options» get the Quick Switch too. Picking a folder now selects that node in the tree and the dialog syncs its own path field, instead of a string being pasted into an input box",
          ja: "WinRAR の「解凍先とオプション」のようなダイアログでも QS バーが表示されます。フォルダーを選ぶとツリー内のそのノードが選択され、パス欄はダイアログ自身が同期します。入力欄に文字列を流し込むことはもうありません",
          es: "Diálogos como «ruta y opciones de extracción» de WinRAR ya muestran el Quick Switch. Al elegir una carpeta se selecciona ese nodo en el árbol y el diálogo sincroniza su propio campo de ruta, en lugar de pegar una cadena en una caja de texto",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "树里显示的是系统本地化名称（`Documents` 显示为「文档」、`D:\\` 显示为「Data (D:)」），跳转会先向系统查询该文件夹的显示名再匹配，因此中文系统下也能正确定位",
          en: "Trees show the shell's localised names (Documents appears as 「文档」, D:\\ as 「Data (D:)」), so the jump asks the shell for the folder's display name before matching — it lands correctly on a Chinese system too",
          ja: "ツリーには OS のローカライズ名が表示される（Documents は「文档」、D:\\ は「Data (D:)」）ため、移動時にまずシステムへ表示名を問い合わせてから照合します。中国語環境でも正しく到達します",
          es: "Los árboles muestran los nombres localizados del shell (Documents aparece como 「文档」, D:\\ como 「Data (D:)」), así que el salto pregunta primero al sistema por el nombre visible de la carpeta; también acierta en un sistema en chino",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "打开/保存对话框的跳转更快：不再需要按 Ctrl+L，地址栏不会闪现，也不抢焦点，实测耗时从约 520 ms 降到约 270 ms",
          en: "Jumps in Open/Save dialogs are faster: no Ctrl+L, no address bar flashing, no focus stealing — measured at roughly 520 ms down to 270 ms",
          ja: "開く／保存ダイアログへの移動が速くなりました。Ctrl+L 不要、アドレスバーも表示されず、フォーカスも奪いません。実測で約 520 ms から約 270 ms に短縮",
          es: "Los saltos en los diálogos de abrir/guardar son más rápidos: sin Ctrl+L, sin que parpadee la barra de direcciones y sin robar el foco; medido, de unos 520 ms a unos 270 ms",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复在自动跳转途中关闭对话框时，Ctrl+L 被发送到应用自己的主窗口（例如 Notepad3 的编辑区）的问题",
          en: "Fixed Ctrl+L being sent into the application's own main window (Notepad3's editor, for instance) when the dialog was closed mid-jump",
          ja: "自動移動の途中でダイアログを閉じると、Ctrl+L がアプリ自身のメインウィンドウ（Notepad3 の編集領域など）へ送られてしまう問題を修正",
          es: "Se corrigió que Ctrl+L se enviara a la ventana principal de la propia aplicación (el editor de Notepad3, por ejemplo) al cerrar el diálogo en mitad del salto",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复「当前目录」读取总是失败的问题：此前取到的是导航按钮所在的工具栏，导致「已经在该目录」的判断失效、每次都会重复跳转",
          en: "Fixed reading the current folder always failing: it picked up the navigation-buttons toolbar, so «already in that folder» never triggered and every jump ran again",
          ja: "「現在のフォルダー」の取得が常に失敗していた問題を修正。ナビゲーションボタンのツールバーを読んでいたため「すでにそのフォルダーにいる」判定が効かず、毎回移動し直していました",
          es: "Se corrigió que la lectura de la carpeta actual fallara siempre: tomaba la barra de botones de navegación, así que «ya estás en esa carpeta» nunca se detectaba y el salto se repetía cada vez",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "对话框识别更精确：路径框必须是一个**可编辑**的组合框（内部含 Edit 子窗口），因此 IDM 主窗口这类只有输入框加列表的窗口仍不会被误判",
          en: "Dialog detection is tighter: the path field has to be an **editable** combo (one with an Edit child window), so windows like IDM's main one — an edit box plus a list — stay rejected",
          ja: "ダイアログ判定をより厳密にしました。パス欄は **編集可能** なコンボ（内部に Edit 子ウィンドウを持つ）である必要があるため、IDM のメインウィンドウのような「入力欄＋リスト」だけの画面は引き続き除外されます",
          es: "La detección de diálogos es más estricta: el campo de ruta tiene que ser un combo **editable** (con una ventana Edit hija), así que ventanas como la principal de IDM —una caja de texto y una lista— siguen descartándose",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复 QS 栏被对话框盖住：此前搜索栏在置顶层、对话框在普通层，对话框会挡住搜索栏。现在两者同层，搜索栏紧贴在对话框上方一格",
          en: "Fixed the Quick Switch being covered by the dialog: the box sat in the topmost band while the dialog did not, so the dialog could hide it. Both are in the normal band now, with the box one slot above the dialog",
          ja: "QS バーがダイアログに隠れる問題を修正。検索バーは最前面、ダイアログは通常層にいたため隠れていました。現在は同じ層で、検索バーがダイアログのすぐ上に位置します",
          es: "Se corrigió que el diálogo tapara el Quick Switch: la caja estaba en la banda superior y el diálogo no, así que podía ocultarla. Ahora ambos están en la banda normal y la caja queda justo encima del diálogo",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复首次建立索引时进度一直显示 0、百分比恒为 100%、取消重建会把旧索引换成残缺索引、启动后底部显示「0 个文件」这几个问题",
          en: "Fixed the index showing 0 while the first scan ran, the percentage stuck at 100%, cancelling a rebuild replacing the old index with a partial one, and the footer reading «0 files» after startup",
          ja: "初回インデックス作成中に 0 のまま、進捗率が常に 100%、再構築のキャンセルで不完全なインデックスに置き換わる、起動後に「0 個のファイル」と表示される問題を修正",
          es: "Se corrigió que el índice mostrara 0 durante el primer escaneo, que el porcentaje se quedara en 100 %, que cancelar una reconstrucción sustituyera el índice anterior por uno parcial y que el pie mostrara «0 archivos» al arrancar",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "重建索引前会先确认；安装系统服务需要管理员权限，未提权时会明确提示，而不是静默失败",
          en: "Rebuilding the index now asks for confirmation first, and installing the background service says plainly that administrator rights are required instead of failing silently",
          ja: "インデックス再構築の前に確認を表示します。バックグラウンドサービスは管理者権限が必要で、権限がない場合は黙って失敗せず明示します",
          es: "Reconstruir el índice pide confirmación primero, y la instalación del servicio en segundo plano avisa de que hacen falta permisos de administrador en lugar de fallar en silencio",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复应用内安装时路径含正斜杠导致 Windows Installer 报 1619 的问题",
          en: "Fixed the in-app installer failing with Windows Installer error 1619 when the path contained forward slashes",
          ja: "アプリ内インストールでパスにスラッシュが含まれると Windows Installer が 1619 で失敗する問題を修正",
          es: "Se corrigió que el instalador interno fallara con el error 1619 de Windows Installer cuando la ruta contenía barras inclinadas",
        },
      },
    ],
  },
  {
    version: "1.2.4",
    date: "2026-10-31",
    title: {
      zh: "应用内更新：更新 / 仅下载 / 打开下载页面",
      en: "In-app updates: install, download only, or open the release page",
      ja: "アプリ内更新：更新 / ダウンロードのみ / リリースページを開く",
      es: "Actualizaciones dentro de la app: instalar, solo descargar o abrir la página de la versión",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "发现新版本后提供三个操作：「更新」直接下载并在完成后自动完成安装；「仅下载」只下载安装包，下载完提示是否安装；「打开下载页面」打开该版本的 release 页面",
          en: "Three actions once a new version is found: «Update» downloads and installs automatically, «Download only» fetches the installer and then asks whether to install, and «Open release page» opens that release on GitHub",
          ja: "新バージョンを検出すると 3 つの操作：「更新」はダウンロード後に自動でインストール、「仅下载（ダウンロードのみ）」はインストーラーを保存するだけで完了後にインストールするか確認、「打开下载页面（リリースページを開く）」はその版の release ページを開きます",
          es: "Tres acciones al detectar una versión nueva: «Actualizar» descarga e instala automáticamente, «Solo descargar» guarda el instalador y luego pregunta si instalarlo, y «Abrir la página de la versión» abre esa versión en GitHub",
        },
      },
      {
        kind: "new",
        text: {
          zh: "下载在应用内完成，走系统网络组件（WinHTTP），带进度条、已下载大小与实时速度；可随时取消",
          en: "The download runs inside the app through the system network stack (WinHTTP) with a progress bar, byte counter and live speed; it can be cancelled at any time",
          ja: "ダウンロードはアプリ内でシステムのネットワーク層（WinHTTP）経由で行い、進捗バー・取得済みサイズ・実測速度を表示。いつでも中断できます",
          es: "La descarga se hace dentro de la app usando la pila de red del sistema (WinHTTP), con barra de progreso, tamaño descargado y velocidad en vivo; se puede cancelar en cualquier momento",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复「检查更新」找到新版本后按钮点了没反应：此前只是把下载链接丢给浏览器，现在改为应用内直接下载并安装",
          en: "Fixed the update button doing nothing after a new version was found: it used to hand the download link to the browser, now the app downloads and installs it itself",
          ja: "新バージョン検出後に更新ボタンが反応しなかった問題を修正。従来はダウンロードリンクをブラウザーに渡すだけでしたが、アプリ内で直接ダウンロード・インストールします",
          es: "Se corrigió que el botón de actualización no hiciera nada tras detectar una versión nueva: antes solo se pasaba el enlace al navegador; ahora la app descarga e instala por su cuenta",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "安装器会等应用完全退出后再执行，避免「文件被占用」导致安装失败；装完自动启动新版本",
          en: "The installer now waits until the app has fully exited before it runs, so it cannot fail with «file in use»; the new version starts itself afterwards",
          ja: "インストーラーはアプリが完全に終了してから実行されるため「ファイルが使用中」で失敗しません。完了後に新バージョンを自動で起動します",
          es: "El instalador espera a que la app se cierre por completo antes de ejecutarse, así no falla con «el archivo está en uso»; al terminar se inicia la versión nueva",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "更新时自动选择与当前安装方式匹配的安装包（MSI / NSIS），不会再装出第二份 Kestrel",
          en: "The update now picks the installer that matches how this copy was installed (MSI / NSIS), so it never installs a second Kestrel next to the running one",
          ja: "現在のインストール形態に合ったインストーラー（MSI / NSIS）を選ぶようになり、Kestrel が二重に導入されなくなりました",
          es: "La actualización elige ahora el instalador que corresponde al tipo de instalación actual (MSI / NSIS), de modo que nunca instala un segundo Kestrel junto al que está en marcha",
        },
      },
    ],
  },
  {
    version: "1.2.3",
    date: "2026-10-31",
    title: {
      zh: "QS 栏只在真正的打开/保存对话框中弹出",
      en: "The Quick Switch now appears only in real Open/Save dialogs",
      ja: "QS バーは実際の保存/開くダイアログでのみ表示",
      es: "El Quick Switch ahora aparece solo en los diálogos reales de abrir/guardar",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "修复 QS 栏在 IDM 下载完成提示等非文件对话框下方弹出：此前只凭「有输入框 + 有列表」判断，而 IDM 的主窗口恰好两者都有。现在必须同时具备外壳视图与文件名组合框，才会判定为文件对话框",
          en: "Fixed the Quick Switch popping up under non-file dialogs such as IDM's download notification: the old check only looked for 'an edit box and a list', which IDM's main window happens to have. A dialog now has to carry both the shell view and the file name combo",
          ja: "IDM のダウンロード完了通知など、ファイルダイアログ以外でも QS バーが出ていた問題を修正。「入力欄＋リスト」だけでは不十分で、外壳ビューとファイル名コンボの両方がある時だけファイルダイアログと判定します",
          es: "Se corrigió que el Quick Switch apareci bajo diálogos que no son de archivo, como el aviso de descarga de IDM: la comprobación anterior solo buscaba «un campo de edición y una lista», que la ventana principal de IDM cumple. Ahora hace falta tanto la vista del shell como el combo del nombre de archivo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "「另存为」对话框同样能被正确识别（它的文件名框不是 ComboBoxEx32，改用普通 ComboBox）",
          en: "The Save-as dialog is recognised too — its file name box is a plain ComboBox, not a ComboBoxEx32",
          ja: "保存ダイアログも正しく認識されます（ファイル名欄が ComboBoxEx32 ではなく通常の ComboBox のため）",
          es: "El diálogo «Guardar como» también se reconoce: su campo de nombre es un ComboBox normal, no un ComboBoxEx32",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "新增对话框识别测试：把真实系统对话框的控件结构固化为样本，防止将来再次误判",
          en: "Added tests that pin the real system dialogs' control layout, so the detection cannot silently regress",
          ja: "実際のシステムダイアログの控件構造をテストとして固定し、判定の退行を防ぎます",
          es: "Se añadieron pruebas que fijan la estructura real de los diálogos del sistema para que la detección no retroceda en silencio",
        },
      },
    ],
  },
  {
    version: "1.2.2",
    date: "2026-10-31",
    title: {
      zh: "更新检查改由系统网络栈发起，镜像测速对准真实下载",
      en: "Update checks now go through the system network stack; mirror tests hit the real download",
      ja: "更新チェックをシステムのネットワーク層経由に変更、ミラー速度テストを実際のダウンロードに",
      es: "Las comprobaciones usan ahora la pila de red del sistema y las pruebas de espejos miden la descarga real",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "彻底修复检查更新与镜像测速失败：请求改由系统网络组件（WinHTTP）直接发出，不再受页面安全策略限制，也不受浏览器忽略代理设置的影响",
          en: "Update checks and mirror tests now run through the system network stack (WinHTTP): they are no longer held back by the page's security policy or by browsers ignoring the proxy settings",
          ja: "更新チェックとミラー速度テストをシステムネットワーク（WinHTTP）経由に変更。ページセキュリティポリシーやブラウザのプロキシ無視の影響を受けません",
          es: "Las comprobaciones y pruebas de espejos pasan por la pila de red del sistema (WinHTTP): ya no dependen de la política de la página ni de que el navegador ignore el proxy",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复页面自带的安全策略未放行外部请求的问题（这是此前更新功能始终不可用的真正原因）",
          en: "Fixed the page's own security policy blocking outbound requests — the real reason the update feature never worked",
          ja: "ページ自带のセキュリティポリシーが外部リクエストを遮断していた問題を修正（更新機能が使えなかった真因）",
          es: "Corregida la política de seguridad de la página que bloqueaba las peticiones salientes: la causa real del fallo",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "镜像测速改为探测真实安装包地址（只取 1KB），并移除已下线的镜像；可用的镜像会显示真实延迟",
          en: "The mirror test now probes the real installer URL (1 KB only) and the dead mirrors are gone; working ones show their true latency",
          ja: "ミラー速度テストを実際のインストーラー URL の一部（1KB）に変更し、終了したミラーを削除。動作するミラーは実際の遅延を表示",
          es: "La prueba de espejos usa ahora la URL real del instalador (1 KB) y se retiraron los espejos caídos; los que funcionan muestran su latencia real",
        },
      },
    ],
  },
  {
    version: "1.2.1",
    date: "2026-10-31",
    title: {
      zh: "修复检查更新与镜像测速必失败的问题",
      en: "Fixed update checks and mirror speed tests always failing",
      ja: "更新チェックとミラー速度テストが必ず失敗する問題を修正",
      es: "Corregido: la comprobación de actualizaciones y la prueba de espejos siempre fallaban",
    },
    items: [
      {
        kind: "fix",
        text: {
          zh: "修复 1.2.0 的检查更新与镜像测速在任何网络下都必然失败：安全策略未放行外部网络请求，WebView 把所有 fetch 直接拦截了",
          en: "Fixed update checks and mirror speed tests in 1.2.0 failing on every network: the content security policy blocked all outbound requests from the WebView",
          ja: "1.2.0 で更新チェックとミラー速度テストがどのネットワークでも必ず失敗する問題を修正（CSP が WebView の外部リクエストをすべてブロックしていた）",
          es: "Corregido: en la 1.2.0 las comprobaciones y pruebas de espejos fallaban en cualquier red: la política de seguridad bloqueaba todas las peticiones del WebView",
        },
      },
      {
        kind: "new",
        text: {
          zh: "检查更新增加备用源：GitHub API 不可达时自动改用 jsDelivr 查询最新版本号",
          en: "Update checks gained a fallback source: when GitHub's API is unreachable, the newest version is looked up via jsDelivr instead",
          ja: "更新チェックに予備ソースを追加：GitHub API に届かない場合は jsDelivr で最新バージョンを確認",
          es: "La comprobación de actualizaciones ahora tiene una fuente alternativa: si la API de GitHub no responde, se consulta la versión más reciente vía jsDelivr",
        },
      },
    ],
  },
  {
    version: "1.2.0",
    date: "2026-10-31",
    title: {
      zh: "检查更新：自动发现新版本，镜像加速下载",
      en: "Update check: find new releases automatically, mirror-accelerated downloads",
      ja: "更新チェック：新バージョンの自動検出とミラーダウンロード",
      es: "Comprobación de actualizaciones con descarga por espejos",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "自动检查更新：可设每天/每周/从不，支持启动时立即检查；发现新版本时启动器顶部出现提示条，点击直达下载",
          en: "Automatic update checks: daily, weekly or never, with an optional check on every launch; a banner appears in the launcher when a new version is found",
          ja: "自動更新チェック：毎日／毎週／しないから選べ、起動時の確認にも対応。新バージョン検出時はランチャー上部にバナーを表示",
          es: "Comprobaciones automáticas: cada día, cada semana o nunca, con opción al iniciar; un aviso aparece en el lanzador al hallar una versión nueva",
        },
      },
      {
        kind: "new",
        text: {
          zh: "下载镜像与测速：内置多个 GitHub 加速镜像，一键测连通速度，也可填自定义镜像前缀",
          en: "Download mirrors with a live speed test: several GitHub accelerators built in, plus a custom prefix field",
          ja: "ダウンロードミラーと速度テスト：GitHub 加速ミラーを内蔵し、独自の接頭辞も設定できます",
          es: "Espejos de descarga con prueba de velocidad: varios aceleradores de GitHub integrados y prefijo personalizado",
        },
      },
    ],
  },
  {
    version: "1.1.0",
    date: "2026-10-31",
    title: {
      zh: "快速切换：路径导航，跳转只移动不确认",
      en: "Quick Switch: path navigation that moves without confirming",
      ja: "クイック切替：パス移動と、確認しないジャンプ",
      es: "Cambio rápido: navegación por rutas y saltos sin confirmar",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "快速切换支持路径语法：.. 上跳一级、\\ 到盘根、D: 直接切盘、~ 回到用户目录，半截名字自动补全",
          en: "Quick Switch understands paths: .. for up one level, \\ for the drive root, D: to switch drive, ~ for home, and half-typed names complete themselves",
          ja: "クイック切替でパス構文に対応：.. で 1 つ上、\\ でドライブのルート、D: でドライブ切替、~ でホーム、途中までの名前は自動補完",
          es: "Cambio rápido entiende rutas: .. para subir, \\ para la raíz, D: para cambiar de unidad, ~ para la carpeta personal y autocompletado",
        },
      },
      {
        kind: "new",
        text: {
          zh: "快速切换可用 ← / → 在目录层级间来回走，连续下钻不必重新输入",
          en: "← / → walk the folder tree in Quick Switch, so drilling several levels deep needs no retyping",
          ja: "クイック切替で ← / → によりフォルダー階層を移動でき、深く潜っても入力し直す必要がありません",
          es: "← / → recorren el árbol de carpetas en Cambio rápido sin volver a escribir al profundizar",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "快速切换不再代为按下「打开/保存」：只跳转目录，是否使用由用户决定",
          en: "Quick Switch no longer presses Open/Save on the user's behalf: it moves the dialog and leaves the choice to the user",
          ja: "クイック切替が「開く／保存」を自動で押さなくなりました。移動するだけで、使うかどうかはユーザーが決めます",
          es: "Cambio rápido ya no pulsa Abrir/Guardar en nombre del usuario: mueve el diálogo y la decisión queda en sus manos",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复快速切换栏被别的窗口盖住、或反过来浮在其它窗口之上的问题",
          en: "Fixed the Quick Switch box being buried under other windows — or floating above them",
          ja: "クイック切替バーが他のウィンドウに隠れたり、逆に前面に出続けたりする問題を修正",
          es: "Corregido: la barra quedaba detrás de otras ventanas o flotaba sobre ellas",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复文件对话框打开较慢时，快速切换栏第一次唤不出来的问题",
          en: "Fixed the Quick Switch box not appearing the first time on a slow file dialog",
          ja: "ファイルダイアログの表示が遅い場合、クイック切替バーが最初に出ない問題を修正",
          es: "Corregido: la barra no aparecía la primera vez en diálogos de apertura lentos",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复长时间只用鼠标（看文档、看视频）后，双击 Ctrl 偶发失效的问题",
          en: "Fixed double Ctrl occasionally failing after a long stretch of mouse-only use",
          ja: "マウス操作のみが続いた後に Ctrl 二度押しが効かなくなる問題を修正",
          es: "Corregido: el doble Ctrl fallaba a veces tras un uso prolongado solo con el ratón",
        },
      },
    ],
  },
  {
    version: "1.0.0",
    date: "2026-10-30",
    title: {
      zh: "可定制的界面与更稳的运行",
      en: "A more customisable UI, a steadier app",
      ja: "カスタマイズ性と安定性の向上",
      es: "Interfaz más personalizable y más estable",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "界面语言支持「跟随系统」，切换 Windows 语言后自动匹配",
          en: "Interface language can follow the system and match Windows automatically",
          ja: "表示言語が「システムに従う」に対応し、Windows の言語に自動で合わせます",
          es: "El idioma de la interfaz puede seguir al sistema y coincidir con Windows",
        },
      },
      {
        kind: "new",
        text: {
          zh: "关于页新增发布日志，可直接查看每个版本的改动",
          en: "Release notes in About, so every version's changes are visible in the app",
          ja: "「バージョン情報」にリリースノートを追加しました",
          es: "Notas de la versión en «Acerca de» para consultar los cambios",
        },
      },
      {
        kind: "new",
        text: {
          zh: "常规页新增「以管理员身份运行」，需要提权的操作不再被拒绝",
          en: "New “Run as administrator” option so privileged actions stop failing",
          ja: "「管理者として実行」を追加し、権限が必要な操作が通るようになりました",
          es: "Nueva opción «Ejecutar como administrador» para las acciones que requieren permisos",
        },
      },
      {
        kind: "new",
        text: {
          zh: "预览面板可停靠在底部，窄窗口下更省横向空间",
          en: "The preview panel can dock at the bottom, saving horizontal space",
          ja: "プレビューを下部に配置できるようになり、横方向のスペースを節約できます",
          es: "El panel de vista previa puede acoplarse abajo y ahorrar espacio horizontal",
        },
      },
      {
        kind: "new",
        text: {
          zh: "颜色主题可分别调整窗口、卡片、面板、三档文字、描边与选中色",
          en: "Colours are now adjustable per element: window, cards, panels, three text levels, borders and selection",
          ja: "配色を要素ごとに調整可能に（ウィンドウ・カード・パネル・文字3段階・罫線・選択色）",
          es: "Los colores se ajustan por elemento: ventana, tarjetas, paneles, tres niveles de texto, bordes y selección",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "修正高 DPI（如 175%）下窗口尺寸被放大、字体发虚、右栏被裁切的问题",
          en: "Fixed oversized, blurry and clipped windows on high-DPI displays (e.g. 175%)",
          ja: "高 DPI（175% など）でウィンドウが拡大され、文字がぼやけ、右端が切れる問題を修正",
          es: "Corregido el tamaño excesivo, el texto borroso y el recorte en pantallas de DPI alto",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "快速切换栏按整行对齐高度，最后一行与底栏不再被切掉一半",
          en: "The Quick Switch box now snaps to whole rows instead of slicing the last one",
          ja: "クイック切替バーの高さを行単位に揃え、最終行とフッターが欠けないようにしました",
          es: "La barra de cambio rápido ajusta su altura a filas completas y ya no corta la última",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复首次打开设置窗口时界面卡死的问题",
          en: "Fixed the app freezing the first time the settings window opened",
          ja: "設定ウィンドウを初めて開くときに固まる問題を修正",
          es: "Corregido el bloqueo al abrir la ventana de ajustes por primera vez",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复「预览位置」设置不生效的问题",
          en: "Fixed the “preview position” setting having no effect",
          ja: "「プレビューの位置」設定が効かない問題を修正",
          es: "Corregido el ajuste «posición de la vista previa», que no tenía efecto",
        },
      },
      {
        kind: "fix",
        text: {
          zh: "修复启动器已显示时双击 Ctrl 无法隐藏的问题",
          en: "Fixed double Ctrl failing to hide an already visible launcher",
          ja: "ランチャー表示中に Ctrl の二度押しで隠せない問題を修正",
          es: "Corregido: doble Ctrl no ocultaba el lanzador ya visible",
        },
      },
    ],
  },
  {
    version: "0.9.0",
    date: "2026-10-28",
    title: {
      zh: "收藏夹固定项与快捷键预设",
      en: "Pinned folders and shortcut presets",
      ja: "固定フォルダーとショートカットのプリセット",
      es: "Carpetas fijas y atajos predefinidos",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "收藏夹的桌面、下载、文档、图片、音乐、视频作为固定项，可开关与修改路径，不可删除",
          en: "Desktop, Downloads, Documents, Pictures, Music and Videos are pinned: toggle or re-point them, but they cannot be deleted",
          ja: "デスクトップ・ダウンロード・ドキュメント・ピクチャ・ミュージック・ビデオを固定項目に（オン/オフとパス変更が可能、削除は不可）",
          es: "Escritorio, Descargas, Documentos, Imágenes, Música y Vídeos quedan fijados: se pueden activar o redirigir, no borrar",
        },
      },
      {
        kind: "new",
        text: {
          zh: "主快捷键增加常用预设，一键套用",
          en: "Preset shortcuts for the main hotkey, applied in one click",
          ja: "メインのショートカットにプリセットを追加し、ワンクリックで適用",
          es: "Atajos predefinidos para el atajo principal, aplicados con un clic",
        },
      },
      {
        kind: "new",
        text: {
          zh: "界面语言增加繁體中文、日本語、Español",
          en: "Added Traditional Chinese, Japanese and Spanish",
          ja: "繁体字中国語・日本語・スペイン語を追加",
          es: "Se añadieron chino tradicional, japonés y español",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "索引改为压缩存储，磁盘占用大幅下降",
          en: "The index is stored compressed, using far less disk space",
          ja: "インデックスを圧縮保存し、ディスク使用量を大幅に削減",
          es: "El índice se guarda comprimido y ocupa mucho menos disco",
        },
      },
    ],
  },
  {
    version: "0.8.0",
    date: "2026-10-27",
    title: {
      zh: "快速切换吸附文件对话框",
      en: "Quick Switch inside file dialogs",
      ja: "ファイルダイアログに追従するクイック切替",
      es: "Cambio rápido dentro de los diálogos de archivos",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "在打开/保存对话框中按 Ctrl+G，搜索栏吸附到对话框下方",
          en: "Press Ctrl+G in an open/save dialog to attach the search box underneath it",
          ja: "開く／保存ダイアログで Ctrl+G を押すと、検索ボックスが下に吸着します",
          es: "Pulsa Ctrl+G en un diálogo de abrir/guardar para acoplar el buscador debajo",
        },
      },
      {
        kind: "new",
        text: {
          zh: "托盘单击唤起启动器，双击直接打开设置",
          en: "Single-click the tray icon to open the launcher, double-click for settings",
          ja: "トレイをシングルクリックで起動、ダブルクリックで設定",
          es: "Un clic en la bandeja abre el lanzador, doble clic abre los ajustes",
        },
      },
      {
        kind: "improve",
        text: {
          zh: "托盘双击不再误唤醒搜索栏",
          en: "Double-clicking the tray icon no longer wakes the search bar",
          ja: "トレイのダブルクリックで検索バーが誤って開かなくなりました",
          es: "El doble clic en la bandeja ya no abre el buscador por error",
        },
      },
    ],
  },
  {
    version: "0.7.0",
    date: "2026-10-26",
    title: {
      zh: "首个版本",
      en: "First release",
      ja: "最初のリリース",
      es: "Primera versión",
    },
    items: [
      {
        kind: "new",
        text: {
          zh: "极速文件索引与搜索，支持拼音、模糊匹配与路径匹配",
          en: "Fast file indexing and search with pinyin, fuzzy and path matching",
          ja: "高速なインデックスと検索。ピンイン・あいまい一致・パス一致に対応",
          es: "Indexación y búsqueda rápida con pinyin, coincidencia difusa y de rutas",
        },
      },
      {
        kind: "new",
        text: {
          zh: "内置计算器、剪贴板历史、窗口切换与自定义命令",
          en: "Built-in calculator, clipboard history, window switcher and custom commands",
          ja: "電卓・クリップボード履歴・ウィンドウ切替・カスタムコマンドを内蔵",
          es: "Calculadora, historial del portapapeles, conmutador de ventanas y comandos propios",
        },
      },
    ],
  },
];

/** Pick the best available translation for `lang`. */
export function pick(
  text: Partial<Record<Lang, string>> & { zh: string; en: string },
  lang: Lang,
): string {
  return text[lang] ?? (lang === "zh-TW" ? text.zh : undefined) ?? text.en ?? text.zh;
}
