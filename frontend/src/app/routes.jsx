import React from 'react';
import { Navigate } from 'react-router-dom';
import HomePage from '../pages/HomePage/HomePage.jsx';
import EventsPage from '../pages/EventsPage/EventsPage.jsx';
import EventDetailPage from '../pages/EventDetailPage/EventDetailPage.jsx';
import TeamPage from '../pages/TeamPage/TeamPage.jsx';
import AboutPage from '../pages/AboutPage/AboutPage.jsx';
import GalleryPage from '../pages/GalleryPage/GalleryPage.jsx';
import ContactPage from '../pages/ContactPage/ContactPage.jsx';
import LoginPage from '../pages/LoginPage/LoginPage.jsx';
import AdminDashboard from '../pages/AdminDashboard/AdminDashboard.jsx';
import ProtectedRoute from '../auth/ProtectedRoute.jsx';

import { homeLoader } from '../loaders/homeLoader.js';
import { eventsLoader } from '../loaders/eventsLoader.js';
import { eventDetailLoader } from '../loaders/eventDetailLoader.js';
import { teamLoader } from '../loaders/teamLoader.js';
import { galleryLoader } from '../loaders/galleryLoader.js';
import { adminLoader } from '../loaders/adminLoader.js';

import { loginAction } from '../actions/loginAction.js';
import { contactAction } from '../actions/contactAction.js';

export const routes = [
  {
    index: true,
    element: <HomePage />,
    loader: homeLoader,
  },
  {
    path: 'events',
    element: <EventsPage />,
    loader: eventsLoader,
  },
  {
    path: 'events/:slug',
    element: <EventDetailPage />,
    loader: eventDetailLoader,
  },
  {
    path: 'team',
    element: <TeamPage />,
    loader: teamLoader,
  },
  {
    path: 'about',
    element: <AboutPage />,
  },
  {
    path: 'activities',
    element: <Navigate to="/gallery" replace />,
  },
  {
    path: 'achievements',
    element: <Navigate to="/gallery" replace />,
  },
  {
    path: 'gallery',
    element: <GalleryPage />,
    loader: galleryLoader,
  },
  {
    path: 'contact',
    element: <ContactPage />,
    action: contactAction,
  },
  {
    path: 'login',
    element: <LoginPage />,
    action: loginAction,
  },
  // Legacy student/member profile routes removed -> cleanly redirect
  {
    path: 'join',
    element: <Navigate to="/events" replace />,
  },
  {
    path: 'apply',
    element: <Navigate to="/events" replace />,
  },
  {
    path: 'register',
    element: <Navigate to="/events" replace />,
  },
  {
    path: 'dashboard',
    element: <Navigate to="/admin" replace />,
  },
  {
    path: 'admin',
    element: (
      <ProtectedRoute adminOnly>
        <AdminDashboard />
      </ProtectedRoute>
    ),
    loader: adminLoader,
  },
];

export default routes;
