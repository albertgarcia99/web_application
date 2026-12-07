import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import KidsSemestersTab from '@/components/admin/kids/KidsSemestersTab';
import KidsEnrolmentsTab from '@/components/admin/kids/KidsEnrolmentsTab';
import KidsRegistrationsTab from '@/components/admin/kids/KidsRegistrationsTab';

const triggerClass = 'rounded-lg data-[state=active]:bg-green-500 data-[state=active]:text-black';

// Kids semester enrolment (spec 013): semesters, enrolments, registrations.
// Kids groups are created in the Admin Groups tab of feature 014 (program = kids).
const KidsAdminPanel = () => (
  <Tabs defaultValue="semesters" className="w-full">
    <TabsList className="bg-gray-900 border border-gray-800 mb-6 p-1 rounded-xl">
      <TabsTrigger value="semesters" className={triggerClass}>Semesters</TabsTrigger>
      <TabsTrigger value="enrolments" className={triggerClass}>Enrolments</TabsTrigger>
      <TabsTrigger value="registrations" className={triggerClass}>Registrations</TabsTrigger>
    </TabsList>
    <TabsContent value="semesters" className="mt-0"><KidsSemestersTab /></TabsContent>
    <TabsContent value="enrolments" className="mt-0"><KidsEnrolmentsTab /></TabsContent>
    <TabsContent value="registrations" className="mt-0"><KidsRegistrationsTab /></TabsContent>
  </Tabs>
);

export default KidsAdminPanel;
