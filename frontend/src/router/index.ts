import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import StartPage from '../pages/StartPage.vue';

export const routes: RouteRecordRaw[] = [{ path: '/', component: StartPage }];

export const router = createRouter({ history: createWebHistory(), routes });
