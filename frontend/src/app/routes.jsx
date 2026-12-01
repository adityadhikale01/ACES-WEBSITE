import React from 'react';
import { Navigate } from 'react-router-dom';
import { adminRoutes } from '../admin/adminRoutes.jsx';

export const routes = [
  {
    index: true,
    lazy: async () => {
      const [{ default: Component }, { homeLoader }] = await Promise.all([
        import('../pages/HomePage/HomePage.jsx'),
        import('../loaders/homeLoader.js'),
      ]);
      return { Component, loader: homeLoader };
    },
  },
  {
    path: 'events',
    lazy: async () => {
      const [{ default: Component }, { eventsLoader }] = await Promise.all([
        import('../pages/EventsPage/EventsPage.jsx'),
        import('../loaders/eventsLoader.js'),
      ]);
      return { Component, loader: eventsLoader };
    },
  },
  {
    path: 'events/:slug',
    lazy: async () => {
      const [{ default: Component }, { eventDetailLoader }] = await Promise.all([
        import('../pages/EventDetailPage/EventDetailPage.jsx'),
        import('../loaders/eventDetailLoader.js'),
      ]);
      return { Component, loader: eventDetailLoader };
    },
  },
  {
    path: 'team',
    lazy: async () => {
      const [{ default: Component }, { teamLoader }] = await Promise.all([
        import('../pages/TeamPage/TeamPage.jsx'),
        import('../loaders/teamLoader.js'),
      ]);
      return { Component, loader: teamLoader };
    },
  },
  {
    path: 'about',
    lazy: async () => {
      const { default: Component } = await import('../pages/AboutPage/AboutPage.jsx');
      return { Component };
    },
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
    lazy: async () => {
      const [{ default: Component }, { galleryLoader }] = await Promise.all([
        import('../pages/GalleryPage/GalleryPage.jsx'),
        import('../loaders/galleryLoader.js'),
      ]);
      return { Component, loader: galleryLoader };
    },
  },
  {
    path: 'contact',
    lazy: async () => {
      const [{ default: Component }, { contactAction }] = await Promise.all([
        import('../pages/ContactPage/ContactPage.jsx'),
        import('../actions/contactAction.js'),
      ]);
      return { Component, action: contactAction };
    },
  },
  // Separated Admin & Login routes loaded strictly on-demand
  ...adminRoutes,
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
];

export default routes;
