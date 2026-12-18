import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';
import { AboutPage } from './pages/about/about';
import { LoginPage } from './pages/login/login';
import { PredictPage } from './pages/predict/predict';
import { RecordDetailPage } from './pages/record-detail/record-detail';
import { RecordsPage } from './pages/records/records';
import { RegisterPage } from './pages/register/register';

export const routes: Routes = [
  { path: 'login', component: LoginPage, canActivate: [guestGuard], title: 'Log in' },
  { path: 'register', component: RegisterPage, canActivate: [guestGuard], title: 'Register' },
  { path: 'predict', component: PredictPage, canActivate: [authGuard], title: 'Predict severity' },
  { path: 'records', component: RecordsPage, canActivate: [authGuard], title: 'Prediction history' },
  { path: 'records/:id', component: RecordDetailPage, canActivate: [authGuard], title: 'Prediction record' },
  { path: 'about', component: AboutPage, title: 'About the model' },
  { path: '', pathMatch: 'full', redirectTo: 'predict' },
  { path: '**', redirectTo: 'predict' },
];
