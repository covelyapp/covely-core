import { computed, watch, type Ref } from 'vue'

export function useAppTheme(isDark: Ref<boolean>, menuStyle: Ref<string>) {
  // Sync dark class to body and html for global CSS selectors
  watch(isDark, (val) => {
    if (val) {
      document.body.classList.add('dark')
      document.documentElement.classList.add('dark')
    } else {
      document.body.classList.remove('dark')
      document.documentElement.classList.remove('dark')
    }
  }, { immediate: true })

  // MS Money theme overrides
  const currentThemeOverrides = computed(() => {
    if (menuStyle.value !== 'classic') return {}

    if (isDark.value) {
      return {
        common: {
          primaryColor: '#6da5ff',
          primaryColorHover: '#a4c9ff',
          primaryColorPressed: '#ffffff',
          infoColor: '#6da5ff',
          warningColor: '#f59e0b',
          successColor: '#10b981',
          errorColor: '#ef4444',
        },
        Button: {
          borderRadiusMedium: '4px',
          borderRadiusLarge: '4px',
          colorPressed: '#2e3f73',
        },
        Card: {
          borderRadius: '6px',
          borderColor: '#23355e',
        }
      }
    } else {
      return {
        common: {
          primaryColor: '#0c3c84',
          primaryColorHover: '#004dc0',
          primaryColorPressed: '#002277',
          infoColor: '#004dc0',
          warningColor: '#f59e0b',
          successColor: '#10b981',
          errorColor: '#ef4444',
          bodyColor: '#f4f9ff',
        },
        Button: {
          borderRadiusMedium: '4px',
          borderRadiusLarge: '4px',
        },
        Card: {
          borderRadius: '6px',
          borderColor: '#7da7d9',
        }
      }
    }
  })

  return { currentThemeOverrides }
}
