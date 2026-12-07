import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileText, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  buildKidsCsv,
  downloadTextFile,
  fetchExportRows,
  listRegistrations,
  listSemesters,
  registrationPdfUrl,
} from '@/lib/kids';
import { errorText, selectClass, swissDate } from './kidsAdminShared';

const emailState = (r) => {
  if (r.academy_emailed_at && r.parent_emailed_at) return 'Sent';
  if (!r.pdf_path) return 'PDF pending';
  return 'Email pending';
};

// Registrations sub-tab (spec 013 US7): every signed form, its PDF and the spreadsheet.
const KidsRegistrationsTab = () => {
  const { toast } = useToast();
  const [rows, setRows] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [search, setSearch] = useState('');
  const [exportBy, setExportBy] = useState('semester');
  const [exportSemester, setExportSemester] = useState('');
  const [exportYear, setExportYear] = useState(String(new Date().getFullYear()));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [regs, sems] = await Promise.all([listRegistrations(), listSemesters()]);
      setRows(regs);
      setSemesters(sems);
      setExportSemester((current) => current || sems.find((s) => s.status === 'open')?.name || sems[0]?.name || '');
    } catch (err) {
      toast({ title: 'Could not load registrations', description: errorText(err), variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => [r.guardian_name, r.email, ...(r.children ?? []).map((c) => `${c.first_name} ${c.last_name}`)]
      .some((v) => String(v ?? '').toLowerCase().includes(q)));
  }, [rows, search]);

  const openPdf = async (id) => {
    setBusy(id);
    try {
      const { url } = await registrationPdfUrl(id);
      window.open(url, '_blank', 'noopener');
    } catch (err) {
      toast({ title: 'PDF not available', description: errorText(err), variant: 'destructive' });
    } finally {
      setBusy('');
    }
  };

  const downloadCsv = async () => {
    setBusy('csv');
    try {
      const filter = exportBy === 'semester' ? { semester: exportSemester } : { year: exportYear };
      const data = await fetchExportRows(filter);
      const label = exportBy === 'semester' ? exportSemester : exportYear;
      downloadTextFile(`kids-registrations-${String(label).replace(/\s+/g, '-').toLowerCase()}.csv`, buildKidsCsv(data));
      toast({ title: `${data.length} rows exported` });
    } catch (err) {
      toast({ title: 'Export failed', description: errorText(err), variant: 'destructive' });
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border-gray-800 bg-gray-900 text-white">
        <CardHeader>
          <CardTitle>Spreadsheet</CardTitle>
          <CardDescription>All registered children with their answers, for one semester or one year. Opens in Excel.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Label htmlFor="kr-by">By</Label>
            <select id="kr-by" className={selectClass} value={exportBy} onChange={(e) => setExportBy(e.target.value)}>
              <option value="semester">Semester</option>
              <option value="year">Year of registration</option>
            </select>
          </div>
          {exportBy === 'semester' ? (
            <div className="w-56">
              <Label htmlFor="kr-semester">Semester</Label>
              <select id="kr-semester" className={selectClass} value={exportSemester} onChange={(e) => setExportSemester(e.target.value)}>
                {semesters.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
            </div>
          ) : (
            <div className="w-32">
              <Label htmlFor="kr-year">Year</Label>
              <Input id="kr-year" type="number" min="2026" value={exportYear} onChange={(e) => setExportYear(e.target.value)} />
            </div>
          )}
          <Button type="button" onClick={downloadCsv} disabled={busy === 'csv' || (exportBy === 'semester' && !exportSemester)}
            className="bg-green-500 text-black hover:bg-green-400">
            {busy === 'csv' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
            Download spreadsheet
          </Button>
        </CardContent>
      </Card>

      <Card className="border-gray-800 bg-gray-900 text-white">
        <CardHeader>
          <CardTitle>Registrations</CardTitle>
          <CardDescription>Every signed registration form, newest first.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input placeholder="Search parent, email or child" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
          {loading ? <Loader2 className="h-6 w-6 animate-spin text-green-500" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-gray-400">
                  <tr>
                    <th className="p-2">Date</th>
                    <th className="p-2">Parent</th>
                    <th className="p-2">Children</th>
                    <th className="p-2">Language</th>
                    <th className="p-2">Emails</th>
                    <th className="p-2">PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} className="border-t border-gray-800">
                      <td className="p-2">{swissDate(r.signed_at)}</td>
                      <td className="p-2">{r.guardian_name}<span className="block text-xs text-gray-400">{r.email}</span></td>
                      <td className="p-2">{(r.children ?? []).map((c) => `${c.first_name} ${c.last_name}`).join(', ')}</td>
                      <td className="p-2">{r.language}</td>
                      <td className="p-2">{emailState(r)}</td>
                      <td className="p-2">
                        <Button type="button" variant="outline" size="sm" disabled={!r.pdf_path || busy === r.id} onClick={() => openPdf(r.id)}>
                          {busy === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                          <span className="ml-1">Download PDF</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {!filtered.length && <tr><td className="p-2 text-gray-400" colSpan={6}>No registrations yet.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default KidsRegistrationsTab;
