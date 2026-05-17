
# BuildHub — Construction Platform

## Overview
A professional construction platform connecting homeowners with contractors and material suppliers, featuring educational content and a cost estimator. Clean, trust-focused design with blues/grays.

## Pages & Features

### 1. Landing Page
- Hero section with tagline and search bar ("Find contractors, suppliers, or learn about construction")
- Three feature cards: Find Contractors, Material Suppliers, Learn Construction
- Featured contractors carousel
- Testimonials section
- CTA to sign up

### 2. Contractor Directory
- Search & filter by trade (plumber, electrician, mason, etc.), location, and rating
- Contractor cards showing: name, photo, trade, location, rating, contact info
- Detail page per contractor with reviews, portfolio photos, and "Request Quote" button

### 3. Material Suppliers Directory
- Categories: cement, steel, wood, tiles, plumbing, electrical, etc.
- Supplier cards with: name, materials offered, phone, location, map link
- Filter by material type and location

### 4. Cost Estimator Tool
- Step-by-step form: project type (new build, renovation, extension), area (sq ft), location, quality level (basic/standard/premium)
- Breakdown output: foundation, structure, roofing, plumbing, electrical, finishing
- Downloadable/shareable estimate summary

### 5. Educational Content / Knowledge Hub
- Categories: Planning & Permits, Foundation, Structure, Roofing, Plumbing, Electrical, Interior Finishing
- Article cards with thumbnails, reading time
- Article detail page with rich content
- "Construction stages" visual timeline guide for first-time builders

### 6. Authentication
- Sign up / Log in (email-based via Supabase)
- User profiles for homeowners (save favorites, request quotes)
- Contractor profiles (register business, showcase work)
- Role-based access (homeowner vs contractor)

### 7. Dashboard
- **Homeowner**: saved contractors, quote requests, bookmarked articles
- **Contractor**: profile management, incoming quote requests, reviews

### 8. Navigation & Layout
- Professional header with logo, nav links, search, and auth buttons
- Responsive sidebar on dashboard pages
- Footer with quick links, contact info, social links

## Design System
- Primary: deep navy blue
- Accent: orange/amber for CTAs
- Clean cards with subtle shadows
- Professional typography
- Trust indicators: ratings, verified badges, review counts

## Backend (Supabase via Lovable Cloud)
- Tables: profiles, contractors, suppliers, materials, articles, reviews, quote_requests, user_roles
- RLS policies for secure data access
- Storage for contractor portfolio images and article thumbnails

## Initial Launch
Start with static/seed data for contractors, suppliers, and articles. The platform will be fully functional with auth, search, filtering, and the cost estimator.
