import React from 'react';
import { Link } from 'react-router-dom';
import PageSEO from '../components/PageSEO';

const NotFound: React.FC = () => (
  <>
    <PageSEO
      title="Page not found"
      description="This HikmahSphere address does not exist."
      path="/404"
      noIndex
    />
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-3xl font-bold text-slate-900">Page not found</h1>
      <p className="mt-3 text-slate-600">This HikmahSphere address does not exist.</p>
      <Link to="/" className="mt-6 inline-flex font-semibold text-emerald-700">
        Return to the homepage
      </Link>
    </div>
  </>
);

export default NotFound;
