import { useSearchParams } from 'react-router';
import { Activity, Bot, Mic, Ticket, Users } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui';
import { PageContainer, PageHeader } from '@/components/PageHeader';
import { InvitesTab } from '@/components/admin/InvitesTab';
import { UsersTab } from '@/components/admin/UsersTab';
import { SystemTab } from '@/components/admin/SystemTab';
import { AiUsageTab } from '@/components/admin/AiUsageTab';
import { InterviewTab } from '@/components/admin/InterviewTab';

export default function AdminPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'invites';
  return (
    <PageContainer>
      <PageHeader title="Admin" description="Invites, users, system health and interview settings." />
      <Tabs value={tab} onValueChange={(t) => setParams(t === 'invites' ? {} : { tab: t }, { replace: true })}>
        <TabsList className="mb-6">
          <TabsTrigger value="invites">
            <Ticket /> Invites
          </TabsTrigger>
          <TabsTrigger value="users">
            <Users /> Users
          </TabsTrigger>
          <TabsTrigger value="system">
            <Activity /> System
          </TabsTrigger>
          <TabsTrigger value="ai">
            <Bot /> AI usage
          </TabsTrigger>
          <TabsTrigger value="interview">
            <Mic /> Interview
          </TabsTrigger>
        </TabsList>
        <TabsContent value="invites">
          <InvitesTab />
        </TabsContent>
        <TabsContent value="users">
          <UsersTab />
        </TabsContent>
        <TabsContent value="system">
          <SystemTab />
        </TabsContent>
        <TabsContent value="ai">
          <AiUsageTab />
        </TabsContent>
        <TabsContent value="interview">
          <InterviewTab />
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}
