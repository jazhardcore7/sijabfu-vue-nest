import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import App from './App.vue';
import { routes } from './router';

it('renders the page of the current route', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes });
  await router.push('/');

  const wrapper = mount(App, { global: { plugins: [router] } });

  expect(wrapper.get('h1').text()).toBe('SIGMA JF');
});
