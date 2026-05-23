import { createApp, h, Suspense } from "vue";
import App from "./App.vue";
import i18n from "./i18n";

console.log('[App] Backend URL:', import.meta.env.VITE_BACKEND_URL);


const app = createApp({
  render() {
    return h(Suspense, {}, { default: () => h(App) });
  },
});

app.use(i18n);
app.mount("#app");
