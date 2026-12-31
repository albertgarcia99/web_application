import { useTx } from './newLanguage';
import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import CoachAssignmentPanel from '@/components/admin/CoachAssignmentPanel';
import { isCoachAssignmentAvailable } from '@/lib/coachAssignments';
import IntegrationsPanel from '@/components/admin/IntegrationsPanel';
import ClientManagementPanel from '@/components/admin/ClientManagementPanel';
import CampManagementPanel from '@/components/admin/CampManagementPanel';
import MembershipManagementPanel from '@/components/admin/MembershipManagementPanel';
import GroupManagementPanel from '@/components/admin/GroupManagementPanel';
import AdultNoClassDaysPanel from '@/components/admin/AdultNoClassDaysPanel';
import MembershipCollectionsPanel from '@/components/admin/MembershipCollectionsPanel';
import KidsAdminPanel from '@/components/admin/KidsAdminPanel';
import ClothingAdminPanel from '@/components/admin/ClothingAdminPanel';
import TripManagementPanel from '@/components/admin/TripManagementPanel';
import WebsitePanel from '@/components/admin/WebsitePanel';
import NewMasthead from './NewMasthead';

// Same tabs and panels as src/pages/AdminDashboardPage.jsx, in the new layout.
const NewAdminPage = () => {
  const tx = useTx();
  const [coachAssignmentReady, setCoachAssignmentReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    isCoachAssignmentAvailable().then((ready) => {
      if (!cancelled) setCoachAssignmentReady(ready);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <Helmet>
        <title>{tx('Admin Dashboard - Management')}</title>
      </Helmet>
      <NewMasthead title={tx('Admin')} lead={tx('Clients, memberships, groups, camps, kids, collections, coach assignment and the Bexio accounting integration.')} />
      <section className="nf-page nf-skin">
        <Tabs defaultValue="clients" className="w-full">
          <TabsList className="nf-filters mb-8 flex-wrap h-auto">
            <TabsTrigger value="clients">{tx('Client management')}</TabsTrigger>
            <TabsTrigger value="memberships">{tx('Memberships')}</TabsTrigger>
            <TabsTrigger value="groups">{tx('Groups')}</TabsTrigger>
            <TabsTrigger value="no-class-days">{tx('No-class days')}</TabsTrigger>
            <TabsTrigger value="camps">{tx('Camps')}</TabsTrigger>
            <TabsTrigger value="kids">{tx('Kids')}</TabsTrigger>
            <TabsTrigger value="clothing">{tx('Clothing')}</TabsTrigger>
            <TabsTrigger value="trips">{tx('Trips')}</TabsTrigger>
            <TabsTrigger value="collections">{tx('Collections')}</TabsTrigger>
            <TabsTrigger value="integrations">{tx('Bexio integration')}</TabsTrigger>
            <TabsTrigger value="website">{tx('Website')}</TabsTrigger>
            {coachAssignmentReady && <TabsTrigger value="coach-assignment">{tx('Coach assignment')}</TabsTrigger>}
          </TabsList>
          <TabsContent value="clients"><ClientManagementPanel /></TabsContent>
          <TabsContent value="memberships"><MembershipManagementPanel /></TabsContent>
          <TabsContent value="groups"><GroupManagementPanel /></TabsContent>
          <TabsContent value="no-class-days"><AdultNoClassDaysPanel /></TabsContent>
          <TabsContent value="camps"><CampManagementPanel /></TabsContent>
          <TabsContent value="kids"><KidsAdminPanel /></TabsContent>
          <TabsContent value="clothing"><ClothingAdminPanel /></TabsContent>
          <TabsContent value="trips"><TripManagementPanel /></TabsContent>
          <TabsContent value="collections"><MembershipCollectionsPanel /></TabsContent>
          <TabsContent value="integrations"><IntegrationsPanel /></TabsContent>
          <TabsContent value="website"><WebsitePanel /></TabsContent>
          {coachAssignmentReady && <TabsContent value="coach-assignment"><CoachAssignmentPanel /></TabsContent>}
        </Tabs>
      </section>
    </>
  );
};

export default NewAdminPage;
