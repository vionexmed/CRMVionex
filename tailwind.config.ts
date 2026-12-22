import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: { "2xl": "1400px" },
    },
    extend: {
      /*
       * A escala do Fluent, e só ela: 12 / 14 / 16 / 20 / 24 / 28 / 32. O corpo é
       * `text-sm` (14px) e a legenda `text-xs` (12px).
       *
       * Os 11px (`label`) e os 18px (`lg`) saíram: não existem na escala, e um pixel
       * de diferença não lê como hierarquia, lê como desalinho. A entrelinha vem junto
       * de propósito: sem ela o texto herda a do contexto.
       */
      fontSize: {
        xs: ["0.75rem", { lineHeight: "1rem" }],          // 12/16 · Caption 1
        sm: ["0.875rem", { lineHeight: "1.25rem" }],      // 14/20 · Body 1
        base: ["1rem", { lineHeight: "1.375rem" }],       // 16/22 · Subtitle 2
        xl: ["1.25rem", { lineHeight: "1.75rem" }],       // 20/28 · Subtitle 1
        "2xl": ["1.5rem", { lineHeight: "2rem" }],        // 24/32 · Title 3
        "3xl": ["1.75rem", { lineHeight: "2.25rem" }],    // 28/36 · Title 2
        "4xl": ["2rem", { lineHeight: "2.5rem" }],        // 32/40 · Title 1
      },
      fontFamily: {
        /*
         * UMA FAMÍLIA SÓ, a de cada sistema, em dois cortes: `--font-ui` para
         * texto e `--font-display` para título e número grande (20px ou mais).
         */
        sans: ['var(--font-ui)'],
        heading: ['var(--font-display)'],
        mono: ['Consolas', 'ui-monospace', 'Menlo', 'monospace'],
      },
      /*
       * O Fluent trabalha com DOIS pesos: regular e semibold. A Segoe UI não tem
       * o 500, então `font-medium` cairia em regular e o destaque sumiria só em
       * parte das máquinas. Aqui os dois nomes apontam para o mesmo semibold.
       */
      fontWeight: { medium: "600", bold: "600" },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--foco))", // o traço de foco do Fluent é neutro, não a marca
        "traco-forte": "hsl(var(--traco-forte))",
        pressionado: "hsl(var(--pressionado))",
        desabilitado: "hsl(var(--desabilitado))",
        vela: "hsl(var(--vela))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))", fill: "hsl(var(--primary-fill))", hover: "hsl(var(--primary-hover))", active: "hsl(var(--primary-active))", invertido: "hsl(var(--primary-invertido))" },
        secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))", soft: "hsl(var(--destructive-soft))", border: "hsl(var(--destructive-border))", fill: "hsl(var(--destructive-fill))" },
        // Vermelho vivo dos avisos da casca (selo da lateral, ponto do sino). Ver index.css.
        alerta: "hsl(var(--alerta))",
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        accent: { DEFAULT: "hsl(var(--accent))", foreground: "hsl(var(--accent-foreground))" },
        popover: { DEFAULT: "hsl(var(--popover))", foreground: "hsl(var(--popover-foreground))" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
        success: { DEFAULT: "hsl(var(--success))", foreground: "hsl(var(--success-foreground))", soft: "hsl(var(--success-soft))", border: "hsl(var(--success-border))", fill: "hsl(var(--success-fill))" },
        warning: { DEFAULT: "hsl(var(--warning))", foreground: "hsl(var(--warning-foreground))", soft: "hsl(var(--warning-soft))", border: "hsl(var(--warning-border))", fill: "hsl(var(--warning-fill))" },
        info: { DEFAULT: "hsl(var(--info))", foreground: "hsl(var(--info-foreground))", soft: "hsl(var(--info-soft))", border: "hsl(var(--info-border))", fill: "hsl(var(--info-fill))" },
        neutral: { DEFAULT: "hsl(var(--neutral))", soft: "hsl(var(--neutral-soft))" },
        "surface-2": "hsl(var(--surface-2))",
        coluna: "hsl(var(--coluna))",
        chart: {
          1: "hsl(var(--chart-1))", 2: "hsl(var(--chart-2))", 3: "hsl(var(--chart-3))", 4: "hsl(var(--chart-4))", 5: "hsl(var(--chart-5))",
          6: "hsl(var(--chart-6))", 7: "hsl(var(--chart-7))", 8: "hsl(var(--chart-8))",
        },
        pastel: {
          1: { DEFAULT: "hsl(var(--pastel-1))", fg: "hsl(var(--pastel-1-fg))" },
          2: { DEFAULT: "hsl(var(--pastel-2))", fg: "hsl(var(--pastel-2-fg))" },
          3: { DEFAULT: "hsl(var(--pastel-3))", fg: "hsl(var(--pastel-3-fg))" },
          4: { DEFAULT: "hsl(var(--pastel-4))", fg: "hsl(var(--pastel-4-fg))" },
          5: { DEFAULT: "hsl(var(--pastel-5))", fg: "hsl(var(--pastel-5-fg))" },
          6: { DEFAULT: "hsl(var(--pastel-6))", fg: "hsl(var(--pastel-6-fg))" },
          7: { DEFAULT: "hsl(var(--pastel-7))", fg: "hsl(var(--pastel-7-fg))" },
          8: { DEFAULT: "hsl(var(--pastel-8))", fg: "hsl(var(--pastel-8-fg))" },
        },
        stage: {
          1: "var(--stage-1)", 2: "var(--stage-2)", 3: "var(--stage-3)",
          4: "var(--stage-4)", 5: "var(--stage-5)", 6: "var(--stage-6)",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
          muted: "hsl(var(--sidebar-muted))",
        },
      },
      // Superfícies 12px, menus 8px, controles 6px, itens de menu 4px (`rounded`).
      borderRadius: {
        xl: "var(--radius)",
        "2xl": "var(--radius)",
        "3xl": "var(--radius)",
        lg: "var(--radius)",                 /* 12px — superfícies */
        md: "var(--radius-control)",   /* 6px — controles */
        menu: "var(--radius-menu)",    /* 8px — o que flutua */
        sm: "var(--radius-control)",   /* 6px — pequenos elementos */
      },
      /*
       * Sombras do padrão da plataforma. `card` é a do cartão branco sem borda,
       * `card-hover` um degrau acima (cartão clicável sob o cursor), `pop` a do
       * que flutua (menu, janela, gaveta). Os valores moram em index.css, com
       * par no tema escuro.
       */
      boxShadow: {
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
        pop: "var(--shadow-pop)",
        janela: "var(--shadow-janela)",
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
      },
      height: { control: "var(--control-h)", row: "var(--row-h)" },
      minHeight: { control: "var(--control-h)", row: "var(--row-h)" },
      transitionDuration: { 180: "180ms", 240: "240ms", 250: "250ms" },
      transitionTimingFunction: { DEFAULT: "cubic-bezier(0.33, 0, 0.67, 1)" },
      keyframes: {
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
      },
      animation: {
        "accordion-down": "accordion-down 200ms cubic-bezier(0, 0, 0, 1)",
        "accordion-up": "accordion-up 200ms cubic-bezier(0, 0, 0, 1)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
