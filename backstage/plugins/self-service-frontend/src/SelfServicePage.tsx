/*
 * Backstage Plugin: Self-Service Infrastructure Frontend
 * Allows developers to provision VMs, databases, and K8s namespaces
 * from a simple UI without writing any Terraform or Ansible.
 */

import React, { useState } from 'react';
import {
  Page,
  Header,
  Content,
  ContentHeader,
  InfoCard,
  Progress,
  ResponseErrorPanel,
} from '@backstage/core-components';
import { useApi, alertApiRef } from '@backstage/core-plugin-api';
import { selfServiceApiRef } from './api';
import {
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Grid,
  Chip,
  Typography,
  Stepper,
  Step,
  StepLabel,
  Alert,
  Divider,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import ComputerIcon from '@material-ui/icons/Computer';
import StorageIcon from '@material-ui/icons/Storage';
import CloudIcon from '@material-ui/icons/Cloud';

// ─── Styles ───────────────────────────────────────────────────────────────────
const useStyles = makeStyles(theme => ({
  resourceCard: {
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    border: `2px solid transparent`,
    '&:hover': {
      borderColor: theme.palette.primary.main,
      transform: 'translateY(-2px)',
      boxShadow: theme.shadows[4],
    },
  },
  selectedCard: {
    borderColor: theme.palette.primary.main,
    backgroundColor: theme.palette.action.selected,
  },
  chipGroup: {
    display: 'flex',
    gap: theme.spacing(1),
    flexWrap: 'wrap',
    marginTop: theme.spacing(1),
  },
  provisioningStatus: {
    padding: theme.spacing(2),
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette.background.default,
  },
  icon: {
    fontSize: 40,
    marginBottom: theme.spacing(1),
    color: theme.palette.primary.main,
  },
}));

// ─── Resource Type Cards ──────────────────────────────────────────────────────
const RESOURCE_TYPES = [
  {
    id: 'provision-vm',
    label: 'Virtual Machine',
    icon: ComputerIcon,
    description: 'Provision an EC2 VM with security hardening & monitoring pre-configured',
    estimatedTime: '~5 min',
    tags: ['EC2', 'Ansible', 'Auto-hardened'],
  },
  {
    id: 'provision-database',
    label: 'Database',
    icon: StorageIcon,
    description: 'Provision a managed PostgreSQL or MySQL RDS instance',
    estimatedTime: '~8 min',
    tags: ['RDS', 'PostgreSQL', 'Backup enabled'],
  },
  {
    id: 'provision-k8s-namespace',
    label: 'K8s Namespace',
    icon: CloudIcon,
    description: 'Create a Kubernetes namespace with RBAC, NetworkPolicies & quotas',
    estimatedTime: '~2 min',
    tags: ['EKS', 'RBAC', 'NetworkPolicy'],
  },
];

const VM_INSTANCE_TYPES = ['t3.micro', 't3.small', 't3.medium', 't3.large', 'm5.xlarge'];
const DB_ENGINES = ['postgres', 'mysql'];
const DB_SIZES = ['db.t3.micro', 'db.t3.small', 'db.t3.medium', 'db.m5.large'];
const ENVIRONMENTS = ['dev', 'staging', 'prod'];
const QUOTA_PROFILES = ['small', 'medium', 'large'];
const PROVISIONING_STEPS = ['Select Resource', 'Configure', 'Review', 'Provision'];

// ─── Main Component ───────────────────────────────────────────────────────────
export const SelfServicePage = () => {
  const classes = useStyles();
  const selfServiceApi = useApi(selfServiceApiRef);
  const alertApi = useApi(alertApiRef);

  const [activeStep, setActiveStep] = useState(0);
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [provisioningResult, setProvisioningResult] = useState<any>(null);
  const [error, setError] = useState<Error | null>(null);

  const [config, setConfig] = useState({
    resourceName: '',
    environment: 'dev',
    instanceType: 't3.micro',
    dbEngine: 'postgres',
    dbSize: 'db.t3.micro',
    quotaProfile: 'small',
    roles: ['common', 'security-hardening', 'monitoring-agent'],
  });

  const handleNext = () => setActiveStep(prev => prev + 1);
  const handleBack = () => setActiveStep(prev => prev - 1);

  const isNameValid = (name: string) => /^[a-z][a-z0-9-]{2,30}$/.test(name);

  const handleProvision = async () => {
    setLoading(true);
    setError(null);

    try {
      const payload = {
        action: selectedType!,
        environment: config.environment,
        resource_name: config.resourceName,
        config: buildConfigPayload(),
      };

      const result = await selfServiceApi.provision(payload);
      setProvisioningResult(result);
      setActiveStep(4); // Done

      alertApi.post({
        message: `✅ Provisioning started for "${config.resourceName}"! Ticket: ${result.ticketId}`,
        severity: 'success',
      });
    } catch (err: any) {
      setError(err);
      alertApi.post({
        message: `❌ Provisioning failed: ${err.message}`,
        severity: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  const buildConfigPayload = () => {
    switch (selectedType) {
      case 'provision-vm':
        return { instance_type: config.instanceType, roles: config.roles.join(',') };
      case 'provision-database':
        return { engine: config.dbEngine, size: config.dbSize };
      case 'provision-k8s-namespace':
        return { quota_tier: config.quotaProfile };
      default:
        return {};
    }
  };

  // ─── Step Renderers ─────────────────────────────────────────────────────────
  const renderStep0 = () => (
    <Grid container spacing={3}>
      {RESOURCE_TYPES.map(rt => {
        const Icon = rt.icon;
        return (
          <Grid item xs={12} md={4} key={rt.id}>
            <InfoCard
              className={`${classes.resourceCard} ${selectedType === rt.id ? classes.selectedCard : ''}`}
              onClick={() => setSelectedType(rt.id)}
            >
              <Icon className={classes.icon} />
              <Typography variant="h6">{rt.label}</Typography>
              <Typography variant="body2" color="textSecondary">{rt.description}</Typography>
              <Typography variant="caption">⏱ {rt.estimatedTime}</Typography>
              <div className={classes.chipGroup}>
                {rt.tags.map(tag => <Chip key={tag} label={tag} size="small" />)}
              </div>
            </InfoCard>
          </Grid>
        );
      })}
    </Grid>
  );

  const renderStep1 = () => (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <TextField
          fullWidth
          label="Resource Name"
          value={config.resourceName}
          onChange={e => setConfig({ ...config, resourceName: e.target.value })}
          helperText="Lowercase letters, numbers, hyphens. 3-30 chars. e.g. my-api-db"
          error={config.resourceName.length > 0 && !isNameValid(config.resourceName)}
          variant="outlined"
        />
      </Grid>

      <Grid item xs={12} md={6}>
        <FormControl fullWidth variant="outlined">
          <InputLabel>Environment</InputLabel>
          <Select
            value={config.environment}
            onChange={e => setConfig({ ...config, environment: e.target.value as string })}
            label="Environment"
          >
            {ENVIRONMENTS.map(env => (
              <MenuItem key={env} value={env}>
                {env === 'prod' ? '⚠️ ' : ''}{env.toUpperCase()}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Grid>

      {selectedType === 'provision-vm' && (
        <Grid item xs={12} md={6}>
          <FormControl fullWidth variant="outlined">
            <InputLabel>Instance Type</InputLabel>
            <Select
              value={config.instanceType}
              onChange={e => setConfig({ ...config, instanceType: e.target.value as string })}
              label="Instance Type"
            >
              {VM_INSTANCE_TYPES.map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}
            </Select>
          </FormControl>
        </Grid>
      )}

      {selectedType === 'provision-database' && (
        <>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth variant="outlined">
              <InputLabel>Database Engine</InputLabel>
              <Select value={config.dbEngine} onChange={e => setConfig({ ...config, dbEngine: e.target.value as string })} label="Database Engine">
                {DB_ENGINES.map(e => <MenuItem key={e} value={e}>{e}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth variant="outlined">
              <InputLabel>Instance Size</InputLabel>
              <Select value={config.dbSize} onChange={e => setConfig({ ...config, dbSize: e.target.value as string })} label="Instance Size">
                {DB_SIZES.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
        </>
      )}

      {selectedType === 'provision-k8s-namespace' && (
        <Grid item xs={12} md={6}>
          <FormControl fullWidth variant="outlined">
            <InputLabel>Quota Profile</InputLabel>
            <Select value={config.quotaProfile} onChange={e => setConfig({ ...config, quotaProfile: e.target.value as string })} label="Quota Profile">
              {QUOTA_PROFILES.map(p => <MenuItem key={p} value={p}>{p}</MenuItem>)}
            </Select>
          </FormControl>
        </Grid>
      )}

      {config.environment === 'prod' && (
        <Grid item xs={12}>
          <Alert severity="warning">
            ⚠️ Production provisioning requires approval from the platform team. A ticket will be created automatically.
          </Alert>
        </Grid>
      )}
    </Grid>
  );

  const renderStep2 = () => (
    <InfoCard title="Review your request">
      <Grid container spacing={2}>
        {[
          ['Resource type', RESOURCE_TYPES.find(r => r.id === selectedType)?.label],
          ['Resource name', config.resourceName],
          ['Environment', config.environment.toUpperCase()],
          selectedType === 'provision-vm' && ['Instance type', config.instanceType],
          selectedType === 'provision-database' && ['DB engine', `${config.dbEngine} (${config.dbSize})`],
          selectedType === 'provision-k8s-namespace' && ['Quota profile', config.quotaProfile],
        ].filter(Boolean).map(([label, value]: any) => (
          <React.Fragment key={label}>
            <Grid item xs={5}><Typography variant="body2" color="textSecondary">{label}</Typography></Grid>
            <Grid item xs={7}><Typography variant="body2"><strong>{value}</strong></Typography></Grid>
          </React.Fragment>
        ))}
      </Grid>
    </InfoCard>
  );

  const renderDone = () => (
    <InfoCard title="✅ Provisioning started!">
      <Typography>Ticket ID: <strong>{provisioningResult?.ticketId}</strong></Typography>
      <Typography>You'll receive a Slack notification when it's ready.</Typography>
      <Button variant="outlined" href={`https://github.com/your-org/idp-platform/actions`} target="_blank">
        View GitHub Actions Run
      </Button>
    </InfoCard>
  );

  return (
    <Page themeId="tool">
      <Header title="🛠️ Self-Service Infrastructure" subtitle="Provision resources in minutes, not days" />
      <Content>
        <ContentHeader title="New Resource Request" />

        <Stepper activeStep={activeStep} style={{ marginBottom: 32 }}>
          {PROVISIONING_STEPS.map(label => (
            <Step key={label}><StepLabel>{label}</StepLabel></Step>
          ))}
        </Stepper>

        {error && <ResponseErrorPanel error={error} />}
        {loading && <Progress />}

        {activeStep === 0 && renderStep0()}
        {activeStep === 1 && renderStep1()}
        {activeStep === 2 && renderStep2()}
        {activeStep === 4 && renderDone()}

        {activeStep < 3 && (
          <Grid container justifyContent="flex-end" spacing={2} style={{ marginTop: 24 }}>
            {activeStep > 0 && (
              <Grid item><Button onClick={handleBack} disabled={loading}>Back</Button></Grid>
            )}
            {activeStep < 2 && (
              <Grid item>
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleNext}
                  disabled={
                    (activeStep === 0 && !selectedType) ||
                    (activeStep === 1 && (!config.resourceName || !isNameValid(config.resourceName)))
                  }
                >
                  Next
                </Button>
              </Grid>
            )}
            {activeStep === 2 && (
              <Grid item>
                <Button variant="contained" color="primary" onClick={handleProvision} disabled={loading}>
                  🚀 Provision
                </Button>
              </Grid>
            )}
          </Grid>
        )}
      </Content>
    </Page>
  );
};
